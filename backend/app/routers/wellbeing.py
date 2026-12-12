from collections import Counter
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query as FastQuery
from sqlalchemy.orm import Session, joinedload

from ..auth import get_current_user
from ..database import get_db
from ..models import Appointment, CounsellingSession, Notification, Query, QueryCategory, Role, User
from ..schemas import (
    AppointmentBookRequest,
    AppointmentFeedbackRequest,
    AppointmentStatusUpdate,
    CounsellingSessionCreateRequest,
    CounsellingSlotCreateRequest,
)

router = APIRouter(prefix="/api/wellbeing", tags=["Counselling & Medical Support"])


def _serialize_appointment(appt: Appointment, viewer: User) -> dict:
    is_counsellor = viewer.role.name == "counsellor"
    is_owner = appt.student_id == viewer.id
    # Privacy: non-owners and non-counselling staff only see anonymized slot availability
    show_private = is_counsellor or is_owner
    return {
        "id": appt.id,
        "service_type": appt.service_type,
        "staff_name": appt.staff.full_name,
        "staff_designation": appt.staff.designation,
        "mode": appt.mode,
        "slot_date": appt.slot_date,
        "slot_time": appt.slot_time,
        "can_bring_friend": bool(appt.can_bring_friend),
        "slot_kind": appt.slot_kind or "counselling",
        "location_or_link": appt.location_or_link if show_private or appt.status == "available" else "Protected",
        "status": appt.status,
        "is_mine": is_owner,
        "student_id": appt.student_id if show_private else None,
        "student_name": appt.student.full_name if (show_private and appt.student) else None,
        "confidential_topic": appt.confidential_topic if show_private else "",
        "student_notes": appt.student_notes if show_private else "",
        "staff_notes": appt.staff_notes if show_private else "",
        "access_feedback_rating": appt.access_feedback_rating if show_private else None,
        "access_feedback_note": appt.access_feedback_note if show_private else "",
    }


@router.get("/info")
def get_support_info():
    return {
        "emergency_contacts": [
            {
                "title": "Campus 24/7 Mental Health & Crisis Desk",
                "phone": "Ext. 5555 · +91-80-4000-5555",
                "note": "Immediate human support — urgent concerns never wait in a booking queue.",
                "type": "mental_health",
            },
            {
                "title": "Campus Medical Emergency & Ambulance",
                "phone": "Ext. 4444 · +91-80-4000-4444",
                "note": "Medical Centre, Ground Floor, East Wing (24/7 Nurse & On-Call Doctor).",
                "type": "medical",
            },
            {
                "title": "Tele-MANAS National Helpline (India)",
                "phone": "14416 / 1800-891-4416",
                "note": "Free 24/7 confidential tele-mental health support.",
                "type": "national",
            },
        ],
        "counselling_service": {
            "location": "Wellness Block, Room W-102 (Private Entrance)",
            "hours": "Monday – Saturday · 9:30 AM – 6:00 PM",
            "privacy_promise": "Your identity, topic, and session details are strictly confidential and visible only to authorised counselling professionals — never to faculty, peers, or parents without explicit consent (except imminent safety emergencies).",
        },
        "medical_service": {
            "location": "Campus Medical Centre, Ground Floor, East Wing",
            "hours": "24/7 First-Aid & Nurse · Doctor OP: 9:00 AM – 7:00 PM (Walk-in, No Slot Needed)",
            "privacy_promise": "General medical and first-aid support is walk-in for immediate care. Clinical notes remain private with the Campus Medical Centre duty doctor and nurse.",
            "duty_roster": [
                {
                    "role": "Shift Duty Doctor (OP Clinic)",
                    "name": "Dr. Kiran Deshmukh (MBBS)",
                    "shift": "Morning & Afternoon OP · 9:00 AM – 7:00 PM",
                    "location": "Medical Centre, Cabin MED-01 (East Wing)",
                    "contact": "Ext. 4441 · +91-98450-11223",
                    "status": "On Duty Now",
                },
                {
                    "role": "Evening / Night Duty Doctor (On-Call)",
                    "name": "Dr. Anitha Rao (MBBS)",
                    "shift": "7:00 PM – 9:00 AM (24/7 Emergency Cover)",
                    "location": "Medical Centre / Faculty Quarters On-Call",
                    "contact": "Ext. 4444 · +91-98450-11224",
                    "status": "On-Call Shift",
                },
                {
                    "role": "Shift Staff Nurse (First-Aid)",
                    "name": "Sister Kavya Menon (GNM)",
                    "shift": "Day Shift · 8:00 AM – 8:00 PM",
                    "location": "First-Aid & Dressing Room, East Wing",
                    "contact": "Ext. 4442",
                    "status": "On Duty Now",
                },
                {
                    "role": "Night Shift Nurse (First-Aid)",
                    "name": "Brother Manoj Kumar (B.Sc Nursing)",
                    "shift": "Night Shift · 8:00 PM – 8:00 AM",
                    "location": "First-Aid & Observation Ward, East Wing",
                    "contact": "Ext. 4443",
                    "status": "Night Rotation",
                },
            ],
            "ambulance": {
                "driver_name": "Raju Naik",
                "phone": "+91-98450-99108 (Ext. 4444)",
                "vehicle_number": "TS-09-CB-1080 (Campus Basic Life Support Van)",
                "pickup_bay": "Medical Centre East Gate Bay (2-min dispatch anywhere on campus)",
                "availability": "24/7 Dedicated Campus & Hospital Transfer",
            },
        },
    }


@router.get("/slots")
def list_slots(
    service_type: Optional[str] = FastQuery(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(Appointment).options(
        joinedload(Appointment.staff),
        joinedload(Appointment.student),
    ).filter(Appointment.slot_kind != "navigator")
    if service_type and service_type != "all":
        query = query.filter(Appointment.service_type == service_type)

    appts = query.order_by(Appointment.slot_date, Appointment.slot_time).all()
    if current_user.role.name == "counsellor":
        return [_serialize_appointment(a, current_user) for a in appts]

    # Students and other roles only see available slots or their own booked appointments
    visible = [a for a in appts if a.status == "available" or a.student_id == current_user.id]
    return [_serialize_appointment(a, current_user) for a in visible]


@router.post("/slots/{slot_id}/book")
def book_slot(
    slot_id: int,
    payload: AppointmentBookRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    appt = (
        db.query(Appointment)
        .options(joinedload(Appointment.staff))
        .filter(Appointment.id == slot_id)
        .first()
    )
    if not appt:
        raise HTTPException(status_code=404, detail="Appointment slot not found.")
    if appt.status != "available":
        raise HTTPException(status_code=400, detail="This slot is no longer available.")

    if payload.mode not in ("online", "in_person"):
        raise HTTPException(status_code=400, detail="Mode must be 'online' or 'in_person'.")

    appt.student_id = current_user.id
    appt.mode = payload.mode
    appt.confidential_topic = payload.confidential_topic.strip()
    appt.student_notes = payload.student_notes.strip()
    appt.status = "requested"
    if payload.mode == "online":
        appt.location_or_link = f"Private Tele-Room · meet.campusbridge.edu/care-{appt.id}"
    else:
        appt.location_or_link = (
            "Wellness Block, Room W-102"
            if appt.service_type == "counselling"
            else "Campus Medical Centre, East Wing"
        )

    db.add(
        Notification(
            user_id=current_user.id,
            title=f"{appt.service_type.title()} Appointment Requested",
            message=f"Slot on {appt.slot_date} at {appt.slot_time} ({appt.mode.replace('_', ' ')}) with {appt.staff.full_name} is awaiting confirmation.",
            notif_type="appointment",
            link_path="/wellbeing",
        )
    )
    db.add(
        Notification(
            user_id=appt.staff_id,
            title=f"New Confidential {appt.service_type.title()} Request",
            message=f"{appt.slot_date} · {appt.slot_time} ({appt.mode.replace('_', ' ')})",
            notif_type="appointment",
            link_path="/wellbeing",
        )
    )
    db.commit()
    db.refresh(appt)
    return _serialize_appointment(appt, current_user)


@router.patch("/slots/{slot_id}/status")
def update_slot_status(
    slot_id: int,
    payload: AppointmentStatusUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    appt = (
        db.query(Appointment)
        .options(joinedload(Appointment.staff), joinedload(Appointment.student))
        .filter(Appointment.id == slot_id)
        .first()
    )
    if not appt:
        raise HTTPException(status_code=404, detail="Appointment not found.")

    is_counsellor = current_user.role.name == "counsellor"
    is_owner_cancelling = appt.student_id == current_user.id and payload.status == "cancelled"
    if not is_counsellor and not is_owner_cancelling:
        raise HTTPException(status_code=403, detail="Only authorised wellbeing staff can confirm or complete appointments.")

    if payload.status not in ("confirmed", "completed", "cancelled"):
        raise HTTPException(status_code=400, detail="Invalid appointment status.")

    if payload.status == "cancelled" and is_owner_cancelling:
        student_id = appt.student_id
        appt.student_id = None
        appt.status = "available"
        appt.confidential_topic = ""
        appt.student_notes = ""
        db.commit()
        return {"ok": True, "reset_to_available": True, "cancelled_by": student_id}

    appt.status = payload.status
    if payload.staff_notes is not None:
        appt.staff_notes = payload.staff_notes
    if payload.location_or_link:
        appt.location_or_link = payload.location_or_link

    if appt.student_id:
        db.add(
            Notification(
                user_id=appt.student_id,
                title=f"Appointment {payload.status.title()}",
                message=f"Your {appt.service_type} slot on {appt.slot_date} at {appt.slot_time} is now {payload.status}. Location/Link: {appt.location_or_link}",
                notif_type="appointment",
                link_path="/wellbeing",
            )
        )
    db.commit()
    db.refresh(appt)
    return _serialize_appointment(appt, current_user)


@router.post("/slots/{slot_id}/feedback")
def submit_access_feedback(
    slot_id: int,
    payload: AppointmentFeedbackRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    appt = db.query(Appointment).filter(Appointment.id == slot_id).first()
    if not appt or appt.student_id != current_user.id:
        raise HTTPException(status_code=403, detail="You can only leave feedback for your own appointment.")
    appt.access_feedback_rating = payload.rating
    appt.access_feedback_note = payload.note.strip()
    db.commit()
    return {"ok": True}


def _require_counsellor(user: User):
    if user.role.name != "counsellor":
        raise HTTPException(
            status_code=403,
            detail="Strictly confidential: accessible only to licensed Campus Counsellors.",
        )


@router.get("/counsellor/caseload")
def get_counsellor_caseload(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_counsellor(current_user)
    sessions = (
        db.query(CounsellingSession)
        .options(
            joinedload(CounsellingSession.student).joinedload(User.student_profile),
            joinedload(CounsellingSession.counsellor),
        )
        .order_by(CounsellingSession.session_date.desc(), CounsellingSession.id.desc())
        .all()
    )
    students = (
        db.query(User)
        .join(Role, User.role_id == Role.id)
        .options(joinedload(User.student_profile))
        .filter(Role.name.in_(["student", "mentor"]))
        .order_by(User.full_name)
        .all()
    )

    return {
        "sessions": [
            {
                "id": s.id,
                "student_id": s.student_id,
                "student_name": s.student.full_name,
                "student_meta": (
                    f"{s.student.student_profile.branch} · Year {s.student.student_profile.year} ({s.student.student_profile.roll_number})"
                    if s.student.student_profile
                    else s.student.designation
                ),
                "counsellor_name": s.counsellor.full_name,
                "appointment_id": s.appointment_id,
                "session_date": s.session_date,
                "reason_category": s.reason_category,
                "presenting_concern": s.presenting_concern,
                "observations": s.observations,
                "care_plan_prescribed": s.care_plan_prescribed,
                "follow_up_recommended": s.follow_up_recommended,
                "risk_level": s.risk_level,
            }
            for s in sessions
        ],
        "students": [
            {
                "id": u.id,
                "full_name": u.full_name,
                "designation": u.designation,
                "roll_number": u.student_profile.roll_number if u.student_profile else "",
            }
            for u in students
        ],
    }


@router.post("/counsellor/sessions")
def create_counselling_session(
    payload: CounsellingSessionCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_counsellor(current_user)
    student = db.query(User).filter(User.id == payload.student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found.")

    session_rec = CounsellingSession(
        student_id=payload.student_id,
        counsellor_id=current_user.id,
        appointment_id=payload.appointment_id,
        session_date=payload.session_date,
        reason_category=payload.reason_category.strip(),
        presenting_concern=payload.presenting_concern.strip(),
        observations=payload.observations.strip(),
        care_plan_prescribed=payload.care_plan_prescribed.strip(),
        follow_up_recommended=payload.follow_up_recommended.strip(),
        risk_level=payload.risk_level if payload.risk_level in ("Low", "Moderate", "High") else "Low",
    )
    db.add(session_rec)

    if payload.appointment_id:
        appt = db.query(Appointment).filter(Appointment.id == payload.appointment_id).first()
        if appt:
            appt.status = "completed"
            appt.staff_notes = payload.care_plan_prescribed.strip()

    db.commit()
    db.refresh(session_rec)
    return {"ok": True, "id": session_rec.id}


@router.post("/counsellor/slots")
def add_counselling_slot(
    payload: CounsellingSlotCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_counsellor(current_user)
    if payload.mode not in ("online", "in_person"):
        raise HTTPException(status_code=400, detail="Mode must be 'online' or 'in_person'.")

    appt = Appointment(
        service_type="counselling",
        staff_id=current_user.id,
        mode=payload.mode,
        slot_date=payload.slot_date,
        slot_time=payload.slot_time.strip(),
        location_or_link=(
            "Private Tele-Room (Online)" if payload.mode == "online" else "Wellness Block, Room W-102"
        ),
        status="available",
    )
    db.add(appt)
    db.commit()
    db.refresh(appt)
    return {"ok": True, "id": appt.id}


@router.get("/counsellor/insights")
def get_counsellor_mental_health_insights(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_counsellor(current_user)
    sessions = db.query(CounsellingSession).all()
    appts = db.query(Appointment).filter(Appointment.service_type == "counselling").all()
    mh_cat = db.query(QueryCategory).filter(QueryCategory.slug == "mental_health").first()
    mh_queries = (
        db.query(Query).filter(Query.category_id == mh_cat.id).all() if mh_cat else []
    )

    reasons = Counter(s.reason_category for s in sessions)
    risks = Counter(s.risk_level for s in sessions)
    modes = Counter(a.mode for a in appts if a.status != "available")
    unique_students = len({s.student_id for s in sessions} | {a.student_id for a in appts if a.student_id})

    return {
        "summary": {
            "active_students_supported": unique_students,
            "total_sessions_logged": len(sessions),
            "pending_or_confirmed_slots": sum(1 for a in appts if a.status in ("requested", "confirmed")),
            "available_slots": sum(1 for a in appts if a.status == "available"),
            "mental_health_tickets": len(mh_queries),
            "high_risk_cases": risks.get("High", 0),
        },
        "concerns_breakdown": [{"reason": k, "count": v} for k, v in reasons.items()],
        "risk_distribution": [
            {"level": lvl, "count": risks.get(lvl, 0)} for lvl in ("Low", "Moderate", "High")
        ],
        "mode_preference": [
            {"name": "Online Tele-Counselling", "value": modes.get("online", 0)},
            {"name": "In-Person (Room W-102)", "value": modes.get("in_person", 0)},
        ],
    }
