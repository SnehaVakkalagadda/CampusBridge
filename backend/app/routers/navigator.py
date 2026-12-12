import json
from datetime import datetime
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
from ..safety import screen_risk
from ..schemas import NavigatorRequestCreate, NavigatorRouteToServiceRequest
from .queries import (
    _notify_crisis_responders,
    _serialize_query,
    compute_first_contact_promise,
    generate_ticket_alias,
)

router = APIRouter(prefix="/api/navigator", tags=["Student Support Navigator"])


@router.get("/info")
def get_navigator_info(
    simulate_offline: bool = FastQuery(default=False),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    svc = db.query(SupportService).filter(SupportService.slug == "support_navigator").first()
    slots = (
        db.query(Appointment)
        .options(joinedload(Appointment.staff))
        .filter(Appointment.slot_kind == "navigator", Appointment.status == "available")
        .order_by(Appointment.slot_date.asc(), Appointment.slot_time.asc())
        .all()
    )

    now = datetime.now()
    # Mon-Sat 09:00-18:00 considered live unless simulate_offline is toggled
    within_hours = (now.weekday() < 6) and (9 <= now.hour < 18)
    is_online = False if simulate_offline else within_hours

    return {
        "service": {
            "id": svc.id if svc else None,
            "name": svc.name if svc else "Student Support Navigator",
            "who_it_is_for": svc.who_it_is_for if svc else "A real person who helps you find the right campus service.",
            "hours": svc.hours if svc else "Mon–Sat · 9:00 AM – 6:00 PM",
            "location": svc.location if svc else "Admin Block Ground Foyer Desk (Demo)",
            "contact_channel": svc.contact_channel if svc else "Ext. 1010 · navigator@campusbridge.edu (Demo)",
        },
        "is_online": is_online,
        "status_label": "Online now" if is_online else "Offline – back at 9:00 AM",
        "back_at_time": "9:00 AM (Next working day)" if now.hour >= 18 or now.weekday() == 6 else "9:00 AM",
        "crisis_contacts": [
            {"name": "Tele-MANAS (24/7 National Helpline)", "phone": "14416 / 1-800-891-4416", "is_demo": False},
            {"name": "Campus 24/7 Crisis & Counselling Line (Demo)", "phone": "Ext. 5555 · +91-80-4000-5555", "is_demo": True},
        ],
        "slots": [
            {
                "id": s.id,
                "slot_date": s.slot_date,
                "slot_time": s.slot_time,
                "mode": s.mode,
                "location_or_link": s.location_or_link,
                "staff_name": s.staff.full_name if s.staff else "Asha Menon",
            }
            for s in slots
        ],
    }


@router.post("/requests")
def create_navigator_request(
    payload: NavigatorRequestCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    note = (payload.note or "").strip()
    risk = screen_risk(note)

    if risk["level"] == "imminent":
        cat = db.query(QueryCategory).filter(QueryCategory.slug == "mental_health").first()
        dept = db.query(Department).filter(Department.code == "WELLBEING").first()
        svc = db.query(SupportService).filter(SupportService.slug == "crisis_line_24x7").first()
        assignee = (
            db.query(User)
            .join(Role, User.role_id == Role.id)
            .filter(User.department_id == dept.id, Role.name == "counsellor", User.is_active == True)
            .first()
            if dept
            else None
        )
        priority = "Urgent"
        promise_dt, promise_label = compute_first_contact_promise("Urgent", True)
        approved_summary = "Urgent wellbeing support request submitted via Navigator page."
        title = "Urgent Wellbeing Support Request"
        risk_flag = True
        risk_level = "imminent"
        request_kind = "standard"
        triage_level = 4
    else:
        cat = (
            db.query(QueryCategory).filter(QueryCategory.slug == "navigator").first()
            or db.query(QueryCategory).filter(QueryCategory.slug == "administration").first()
        )
        dept = db.query(Department).filter(Department.code == "STUDENT_SUPPORT").first()
        svc = db.query(SupportService).filter(SupportService.slug == "support_navigator").first()
        assignee = (
            db.query(User)
            .join(Role, User.role_id == Role.id)
            .filter(User.department_id == dept.id, User.is_active == True)
            .first()
            if dept
            else None
        )
        priority = "High" if risk["level"] == "concern" else "Normal"
        promise_dt, promise_label = compute_first_contact_promise(priority, False)

        method_labels = {
            "chat": "In-app chat",
            "callback": f"Phone callback ({payload.callback_phone or current_user.phone or 'number on profile'})",
            "walkin": "Walk-in desk",
        }
        method_label = method_labels.get(payload.contact_method, "In-app chat")
        timing_label = payload.timing
        if payload.slot_id:
            slot = db.query(Appointment).filter(Appointment.id == payload.slot_id).first()
            if slot:
                timing_label = f"{slot.slot_date} · {slot.slot_time}"
                slot.student_id = current_user.id
                slot.status = "requested"

        approved_summary = (
            f"Student asked to talk with a Student Support Navigator via {method_label} (Timing: {timing_label})."
            + (f" Note: {note}" if note else " Wants help finding the right campus support office.")
        )
        title = f"Talk to Student Support Navigator ({method_label})"
        risk_flag = risk["level"] == "concern"
        risk_level = risk["level"]
        request_kind = "navigator"
        triage_level = 3

    count = db.query(Query).count() + 101
    ticket_code = f"CB-{2026}-{count}"
    description = note or approved_summary

    new_query = Query(
        ticket_code=ticket_code,
        student_id=current_user.id,
        category_id=cat.id,
        routed_department_id=dept.id if dept else None,
        assigned_to_id=assignee.id if assignee else None,
        title=title,
        description=description,
        ai_summary=approved_summary,
        approved_summary=approved_summary,
        contact_preference=payload.contact_method,
        shared_service_ids=json.dumps([svc.id] if svc else []),
        route_reason="Student chose to talk directly to a human Student Support Navigator."
        if risk["level"] != "imminent"
        else "Safety rule matched immediate wellbeing care.",
        primary_service_id=svc.id if svc else None,
        request_kind=request_kind,
        first_contact_promise_at=promise_dt,
        first_contact_promise_label=promise_label,
        triage_level=triage_level,
        priority=priority,
        status="assigned" if assignee else "received",
        risk_flag=risk_flag,
        risk_level=risk_level,
        is_anonymous=payload.is_anonymous,
        ticket_anon_alias=generate_ticket_alias(),
        sla_hours=4 if priority == "Urgent" else 24,
    )
    db.add(new_query)
    db.flush()

    db.add(
        Notification(
            user_id=current_user.id,
            title=f"Navigator Request {ticket_code} Received",
            message=f"A Student Support Navigator will contact you by {promise_label}."
            if risk["level"] != "imminent"
            else f"Urgent care request {ticket_code} received by Counselling team.",
            notif_type="query",
            link_path="/ask-privately",
        )
    )

    if risk["level"] == "imminent":
        _notify_crisis_responders(db, new_query)
    elif assignee:
        db.add(
            Notification(
                user_id=assignee.id,
                title=f"New Navigator Request: {ticket_code}",
                message="A student requested to speak with a Support Navigator.",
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
        "safety_override": risk["level"] == "imminent",
        "promise_label": promise_label,
        "confirmation": f"A navigator will contact you by {promise_label}",
        "crisis_contacts": [
            {"name": "Tele-MANAS (24/7 National Helpline)", "phone": "14416 / 1-800-891-4416", "is_demo": False},
            {"name": "Campus 24/7 Crisis & Counselling Line (Demo)", "phone": "Ext. 5555 · +91-80-4000-5555", "is_demo": True},
        ]
        if risk["level"] == "imminent"
        else [],
        "query": _serialize_query(created, current_user),
    }


@router.post("/requests/{query_id}/route-to-service")
def route_navigator_request_to_service(
    query_id: int,
    payload: NavigatorRouteToServiceRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Navigator claims & routes a student navigator request to a downstream service from the Support Map,
    preserving the student's approved summary and linking the downstream request.
    """
    dept_code = current_user.department.code if current_user.department else ""
    if current_user.role.name not in ("admin", "staff") or (
        current_user.role.name == "staff" and dept_code != "STUDENT_SUPPORT"
    ):
        raise HTTPException(status_code=403, detail="Student Support Navigator or Admin access required.")

    src = db.query(Query).options(joinedload(Query.category)).filter(Query.id == query_id).first()
    if not src:
        raise HTTPException(status_code=404, detail="Navigator request not found.")

    svc = db.query(SupportService).filter(SupportService.id == payload.service_id).first()
    if not svc:
        raise HTTPException(status_code=404, detail="Target support service not found.")
    if getattr(svc, "access_type", "request") == "direct":
        raise HTTPException(
            status_code=400,
            detail=f"{svc.name} is direct walk-in/phone access ({svc.contact_channel}) — no ticket queue is created.",
        )

    # Map support service to appropriate category & department
    slug_to_cat = {
        "counselling_centre": "mental_health",
        "scholarship_cell": "scholarships",
        "accounts_fees": "fees",
        "hostel_office": "hostel",
        "academic_advisor": "academics",
        "anti_ragging_icc": "safety_conduct",
    }
    target_cat_slug = slug_to_cat.get(svc.slug, "administration")
    target_cat = db.query(QueryCategory).filter(QueryCategory.slug == target_cat_slug).first() or src.category
    target_dept = (
        db.query(Department).filter(Department.code == svc.department_code).first()
        if svc.department_code
        else target_cat.default_department
    )

    downstream_assignee = None
    if target_dept:
        downstream_assignee = (
            db.query(User)
            .join(Role, User.role_id == Role.id)
            .filter(
                User.department_id == target_dept.id,
                User.is_active == True,
                Role.name.in_(["staff", "counsellor", "admin"]),
            )
            .first()
        )

    is_clinical = target_cat_slug in ("mental_health", "safety_conduct") or src.risk_flag
    promise_dt, promise_label = compute_first_contact_promise(src.priority, is_clinical)
    count = db.query(Query).count() + 101
    new_code = f"CB-{2026}-{count}"

    routed_reason = (payload.reason or "").strip() or f"Routed by Student Support Navigator to {svc.name}."
    downstream = Query(
        ticket_code=new_code,
        student_id=src.student_id,
        category_id=target_cat.id,
        routed_department_id=target_dept.id if target_dept else None,
        assigned_to_id=downstream_assignee.id if downstream_assignee else None,
        title=f"{svc.name} Support (via Navigator)",
        description=src.approved_summary or src.description,
        ai_summary=src.approved_summary or src.ai_summary,
        approved_summary=src.approved_summary or src.ai_summary,
        contact_preference=src.contact_preference,
        shared_service_ids=json.dumps([svc.id]),
        route_reason=routed_reason,
        primary_service_id=svc.id,
        request_kind="standard",
        routed_from_query_id=src.id,
        first_contact_promise_at=promise_dt,
        first_contact_promise_label=promise_label,
        triage_level=4 if is_clinical else 3,
        priority=src.priority,
        status="assigned" if downstream_assignee else "received",
        risk_flag=src.risk_flag,
        risk_level=src.risk_level,
        is_anonymous=src.is_anonymous,
        ticket_anon_alias=src.ticket_anon_alias or generate_ticket_alias(),
        sla_hours=src.sla_hours,
    )
    db.add(downstream)
    db.flush()

    src.status = "resolved"
    src.updated_at = datetime.utcnow()
    db.add(
        QueryResponse(
            query_id=src.id,
            responder_id=current_user.id,
            message=f"Matched you with {svc.name} ({new_code}). Your approved summary has been transferred so you do not need to explain again.",
            is_official=True,
            attachment_label=svc.name,
        )
    )
    db.add(
        Notification(
            user_id=src.student_id,
            title=f"Navigator Matched Your Request ({new_code})",
            message=f"A Support Navigator connected your request to {svc.name}. Expected first contact: {promise_label}.",
            notif_type="query",
            link_path="/ask-privately",
        )
    )
    if downstream_assignee:
        db.add(
            Notification(
                user_id=downstream_assignee.id,
                title=f"Navigator Handoff: {new_code}",
                message="New student handoff routed from Student Support Navigator.",
                notif_type="query",
                link_path="/staff-dashboard",
            )
        )

    db.commit()
    return {
        "ok": True,
        "downstream_ticket_code": downstream.ticket_code,
        "service_name": svc.name,
        "navigator_query_status": src.status,
    }
