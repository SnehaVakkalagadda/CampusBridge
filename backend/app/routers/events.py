from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query as FastQuery
from sqlalchemy.orm import Session, joinedload

from ..auth import get_current_user
from ..database import get_db
from ..models import Event, EventRegistration, Notification, Role, User
from ..schemas import EventCreateRequest, EventStatusUpdateRequest

router = APIRouter(prefix="/api/events", tags=["Recent Happenings & Events"])


def _serialize_event(ev: Event, viewer_id: int) -> dict:
    reg_users = {r.user_id for r in ev.registrations}
    return {
        "id": ev.id,
        "title": ev.title,
        "event_type": ev.event_type,
        "organizer": ev.organizer,
        "description": ev.description,
        "venue": ev.venue,
        "event_date": ev.event_date,
        "event_time": ev.event_time,
        "registration_deadline": ev.registration_deadline,
        "capacity": ev.capacity,
        "registered_count": len(reg_users),
        "is_registered": viewer_id in reg_users,
        "is_registration_open": ev.is_registration_open,
        "highlight_badge": ev.highlight_badge,
    }


@router.get("")
def list_events(
    event_type: Optional[str] = FastQuery(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(Event).options(joinedload(Event.registrations))
    if event_type and event_type != "ALL":
        query = query.filter(Event.event_type == event_type)
    events = query.order_by(Event.event_date).all()
    return [_serialize_event(ev, current_user.id) for ev in events]


@router.post("/{event_id}/register")
def toggle_event_registration(
    event_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ev = db.query(Event).options(joinedload(Event.registrations)).filter(Event.id == event_id).first()
    if not ev:
        raise HTTPException(status_code=404, detail="Event not found.")
    if not ev.is_registration_open:
        raise HTTPException(status_code=400, detail="Registration is not open for this announcement/event.")

    existing = (
        db.query(EventRegistration)
        .filter(EventRegistration.event_id == event_id, EventRegistration.user_id == current_user.id)
        .first()
    )
    if existing:
        db.delete(existing)
        registered = False
    else:
        if len(ev.registrations) >= ev.capacity:
            raise HTTPException(status_code=400, detail="Event capacity is full.")
        db.add(EventRegistration(event_id=event_id, user_id=current_user.id))
        db.add(
            Notification(
                user_id=current_user.id,
                title=f"Registered: {ev.title}",
                message=f"Confirmed for {ev.event_date} ({ev.event_time}) at {ev.venue}.",
                notif_type="event",
                link_path="/events",
            )
        )
        registered = True
    db.commit()

    ev = db.query(Event).options(joinedload(Event.registrations)).filter(Event.id == event_id).first()
    return {"registered": registered, "event": _serialize_event(ev, current_user.id)}


@router.post("")
def create_event(
    payload: EventCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role.name not in ("staff", "admin"):
        raise HTTPException(status_code=403, detail="Only faculty, staff, or admin can publish events.")

    ev = Event(
        title=payload.title.strip(),
        event_type=payload.event_type,
        organizer=payload.organizer.strip(),
        description=payload.description.strip(),
        venue=payload.venue.strip(),
        event_date=payload.event_date,
        event_time=payload.event_time,
        registration_deadline=payload.registration_deadline,
        capacity=payload.capacity,
        is_registration_open=payload.is_registration_open,
        highlight_badge=payload.highlight_badge.strip(),
    )
    db.add(ev)
    db.flush()

    # Notify students of new event / announcement
    student_users = (
        db.query(User)
        .join(Role, User.role_id == Role.id)
        .filter(Role.name.in_(["student", "mentor"]))
        .all()
    )
    for su in student_users:
        db.add(
            Notification(
                user_id=su.id,
                title=f"New {ev.event_type}: {ev.title}",
                message=f"{ev.event_date} · {ev.venue} (by {ev.organizer})",
                notif_type="event",
                link_path="/events",
            )
        )

    db.commit()
    ev = db.query(Event).options(joinedload(Event.registrations)).filter(Event.id == ev.id).first()
    return _serialize_event(ev, current_user.id)


@router.patch("/{event_id}/status")
def update_event_status(
    event_id: int,
    payload: EventStatusUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role.name not in ("staff", "admin"):
        raise HTTPException(status_code=403, detail="Only faculty, staff, or admin can open or close events.")
    ev = db.query(Event).options(joinedload(Event.registrations)).filter(Event.id == event_id).first()
    if not ev:
        raise HTTPException(status_code=404, detail="Event not found.")
    ev.is_registration_open = payload.is_registration_open
    db.commit()
    return _serialize_event(ev, current_user.id)
