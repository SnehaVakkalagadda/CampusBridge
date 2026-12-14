import json
from datetime import datetime
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query as FastQuery
from sqlalchemy.orm import Session, joinedload

from ..auth import get_current_user
from ..database import get_db
from ..models import (
    Appointment,
    Department,
    Notification,
    Query,
    QueryCategory,
    QueryResponse,
    Role,
    SupportService,
    User,
)
from ..safety import mask_identifiers, screen_medical_emergency, screen_risk
from ..schemas import HelperConsultRequest
from pydantic import BaseModel
from .queries import (
    _notify_crisis_responders,
    _serialize_query,
    compute_first_contact_promise,
    generate_ticket_alias,
    generate_unique_ticket_code,
)

router = APIRouter(prefix="/api/helper", tags=["Worried About Someone Else (Helper Flow)"])

GUIDANCE_PATH = Path(__file__).resolve().parent.parent / "data" / "helper_guidance.json"


def _load_guidance() -> dict:
    with GUIDANCE_PATH.open("r", encoding="utf-8") as f:
        return json.load(f)


class HelperScreenRequest(BaseModel):
    text: str = ""


@router.post("/screen")
def screen_helper_note(
    payload: HelperScreenRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    risk = screen_risk(payload.text)
    med_emerg = screen_medical_emergency(payload.text)
    medical_svc = db.query(SupportService).filter(SupportService.slug == "medical_centre").first()
    return {
        "safety": risk,
        "medical_emergency": med_emerg["is_emergency"],
        "emergency_panel": {
            "title": "Emergency – call now",
            "message": "Stay with your friend if safe and call the Campus Medical Centre or Ambulance directly right now. Do not submit an online form.",
            "call_now_href": "tel:+919845011223",
            "contacts": [
                {
                    "name": "Campus Medical Centre (Demo)",
                    "phone": medical_svc.contact_channel if medical_svc else "Ext. 4444 · +91-98450-11223 (Demo)",
                    "location": medical_svc.location if medical_svc else "East Wing, Ground Floor",
                    "hours": medical_svc.hours if medical_svc else "24/7 Nurse & Ambulance · Doctor OP 9 AM – 7 PM",
                    "is_demo": True,
                },
                {
                    "name": "Campus Ambulance Dispatch (Demo)",
                    "phone": "Ext. 4444 · +91-98450-99108 (Demo)",
                    "location": "Medical Centre East Gate Bay (2-min dispatch)",
                    "hours": "24/7",
                    "is_demo": True,
                },
            ],
            "out_of_hours_alternative": (
                medical_svc.out_of_hours_alternative
                if medical_svc and getattr(medical_svc, "out_of_hours_alternative", "")
                else "After Doctor OP hours: 24/7 Campus Nurse & Ambulance (Ext. 4444 Demo)."
            ),
        }
        if med_emerg["is_emergency"]
        else None,
    }


@router.get("/guidance")
def get_helper_guidance(
    lang: str = FastQuery(default="en"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    data = _load_guidance()
    selected = data.get(lang) or data.get("en")

    # Bring-a-friend counselling slots
    friend_slots = (
        db.query(Appointment)
        .options(joinedload(Appointment.staff))
        .filter(
            Appointment.can_bring_friend == True,
            Appointment.status == "available",
        )
        .order_by(Appointment.slot_date.asc(), Appointment.slot_time.asc())
        .all()
    )

    crisis_svc = db.query(SupportService).filter(SupportService.slug == "crisis_line_24x7").first()
    medical_svc = db.query(SupportService).filter(SupportService.slug == "medical_centre").first()
    icc_svc = db.query(SupportService).filter(SupportService.slug == "anti_ragging_icc").first()

    return {
        "language_code": lang if lang in data else "en",
        "guidance": selected,
        "bring_friend_slots": [
            {
                "id": s.id,
                "slot_date": s.slot_date,
                "slot_time": s.slot_time,
                "mode": s.mode,
                "location_or_link": s.location_or_link,
                "staff_name": s.staff.full_name if s.staff else "Campus Counsellor",
                "can_bring_friend": True,
                "label": "You can bring a friend",
            }
            for s in friend_slots
        ],
        "contacts": {
            "tele_manas": {"name": "Tele-MANAS (24/7 National Helpline)", "phone": "14416 / 1-800-891-4416", "is_demo": False},
            "campus_24x7": {
                "name": crisis_svc.name if crisis_svc else "24/7 Crisis & Immediate Wellbeing Line",
                "phone": crisis_svc.contact_channel if crisis_svc else "Ext. 5555 (Demo)",
                "is_demo": True,
            },
            "medical_centre": {
                "name": medical_svc.name if medical_svc else "Campus Medical Centre",
                "phone": medical_svc.contact_channel if medical_svc else "Ext. 4444 (Demo)",
                "location": medical_svc.location if medical_svc else "East Wing, Ground Floor",
                "is_demo": True,
            },
            "anti_ragging": {
                "name": icc_svc.name if icc_svc else "Anti-Ragging / Internal Complaints Committee",
                "phone": "1800-180-5522",
                "campus_ext": icc_svc.contact_channel if icc_svc else "Ext. 1088 (Demo)",
                "is_demo": False,
            },
        },
    }


@router.post("/consult")
def create_helper_consult(
    payload: HelperConsultRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Create a helper-owned consult or third-party urgent callback request.
    Strictly masks any friend identifiers and NEVER creates or stores a record about the friend.
    """
    if current_user.role.name not in ("student", "mentor"):
        raise HTTPException(status_code=403, detail="Student or Mentor role required.")

    raw_note = (payload.note_masked or "").strip()
    risk = screen_risk(raw_note)
    masked_note = mask_identifiers(raw_note)

    chips = [c.strip().lower() for c in (payload.noticed or []) if c.strip()]
    has_hopelessness = any(c in ("hopelessness", "suicidal", "self_harm") for c in chips)
    has_ragging = any(c in ("ragging", "ragged", "harassed", "harassment") for c in chips)

    is_imminent = bool(payload.urgent) or risk["level"] == "imminent"

    # Decide routing: imminent safety overrides everything; ragging chip goes to Anti-Ragging/ICC
    if is_imminent:
        cat_slug = "mental_health"
        dept_code = "WELLBEING"
        svc_slug = "crisis_line_24x7" if payload.urgent or risk["level"] == "imminent" else "counselling_centre"
        priority = "Urgent"
        risk_flag = True
        risk_level = "imminent"
    elif has_ragging:
        cat_slug = "safety_conduct"
        dept_code = "ANTI_RAGGING"
        svc_slug = "anti_ragging_icc"
        priority = "High"
        risk_flag = has_hopelessness or risk["level"] == "concern"
        risk_level = "concern" if risk_flag else "none"
    else:
        cat_slug = "mental_health"
        dept_code = "WELLBEING"
        svc_slug = "counselling_centre"
        priority = "Urgent" if has_hopelessness else ("High" if risk["level"] == "concern" else "Normal")
        risk_flag = has_hopelessness or risk["level"] == "concern"
        risk_level = "concern" if risk_flag else "none"

    category = db.query(QueryCategory).filter(QueryCategory.slug == cat_slug).first() or db.query(QueryCategory).first()
    dept = db.query(Department).filter(Department.code == dept_code).first()
    svc = db.query(SupportService).filter(SupportService.slug == svc_slug).first()

    assignee = None
    if dept:
        assignee = (
            db.query(User)
            .join(Role, User.role_id == Role.id)
            .filter(
                User.department_id == dept.id,
                User.is_active == True,
                Role.name.in_(["counsellor", "staff", "admin"]),
            )
            .first()
        )

    chip_labels = ", ".join(chips) if chips else "general wellbeing check"
    if payload.urgent:
        title = "Helper Request: Urgent Callback (Third-Party Concern)"
        summary = (
            f"Third-party concern: A student helper is worried about a peer right now and asked for an urgent callback. "
            f"Observed areas: {chip_labels}."
        )
    elif has_ragging and not is_imminent:
        title = "Helper Witness / Conduct Guidance Request"
        summary = (
            f"Third-party conduct concern: Helper noticed potential ragging/harassment ({chip_labels}) and wants safe ICC guidance without identifying peers."
        )
    else:
        title = "Helper Consultation: Supporting a Peer"
        summary = (
            f"Third-party concern: Helper asking advice on how to support a peer ({chip_labels})."
        )

    if masked_note:
        summary = f"{summary} Helper note (de-identified): {masked_note}"

    promise_dt, promise_label = compute_first_contact_promise(priority, True)
    ticket_code = generate_unique_ticket_code(db)

    new_query = Query(
        ticket_code=ticket_code,
        student_id=current_user.id,
        category_id=category.id,
        routed_department_id=dept.id if dept else None,
        assigned_to_id=assignee.id if assignee else None,
        title=title,
        description=summary,
        ai_summary=summary,
        approved_summary=summary,
        contact_preference="phone_callback" if payload.urgent else "portal",
        shared_service_ids=json.dumps([svc.id] if svc else []),
        route_reason="Third-party helper support (no friend identity recorded).",
        primary_service_id=svc.id if svc else None,
        request_kind="third_party_consult",
        first_contact_promise_at=promise_dt,
        first_contact_promise_label=promise_label,
        triage_level=4,
        priority=priority,
        status="assigned" if assignee else "received",
        risk_flag=risk_flag,
        risk_level=risk_level,
        is_anonymous=True,
        ticket_anon_alias=generate_ticket_alias(),
        sla_hours=4 if priority == "Urgent" else 24,
    )
    db.add(new_query)
    db.flush()

    db.add(
        Notification(
            user_id=current_user.id,
            title=f"Support Request {ticket_code} Logged",
            message=f"Your private helper consultation ({ticket_code}) was received. Expected first contact: {promise_label}.",
            notif_type="query",
            link_path="/get-support",
        )
    )

    # Notify counsellors / assigned responder without leaking anything identifying a friend
    if is_imminent or cat_slug == "mental_health":
        _notify_crisis_responders(db, new_query)
    elif assignee:
        db.add(
            Notification(
                user_id=assignee.id,
                title=f"New Helper Guidance Request ({ticket_code})",
                message="A student helper requested confidential guidance regarding a peer concern.",
                notif_type="query",
                link_path="/staff-dashboard",
            )
        )

    db.commit()
    created = (
        db.query(Query)
        .options(
            joinedload(Query.student).joinedload(User.student_profile),
            joinedload(Query.assigned_to),
            joinedload(Query.category),
            joinedload(Query.routed_department),
            joinedload(Query.primary_service),
            joinedload(Query.secondary_service),
            joinedload(Query.responses).joinedload(QueryResponse.responder).joinedload(User.role),
            joinedload(Query.feedback),
        )
        .filter(Query.id == new_query.id)
        .first()
    )

    return {
        "urgent_panel": is_imminent or has_hopelessness,
        "anti_ragging_helpline": "1800-180-5522" if has_ragging else None,
        "masked_note": masked_note,
        "query": _serialize_query(created, current_user),
    }


@router.post("/remind")
def create_helper_reminder(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Create a neutral 2-day check-in reminder notification for the helper (or demo fast-forward)."""
    notif = Notification(
        user_id=current_user.id,
        title="2-Day Helper Check-In",
        message="Checking in – how are you and your friend doing?",
        notif_type="wellbeing",
        link_path="/get-support",
        is_read=False,
    )
    db.add(notif)
    db.commit()
    db.refresh(notif)
    return {
        "ok": True,
        "notification": {
            "id": notif.id,
            "title": notif.title,
            "message": notif.message,
            "created_at": notif.created_at.isoformat(),
        },
    }
