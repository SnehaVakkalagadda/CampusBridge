import json
import secrets
from datetime import datetime, timedelta
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query as FastQuery
from sqlalchemy.orm import Session, joinedload

from ..auth import get_current_user
from ..database import get_db
from ..models import (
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
from ..schemas import (
    ChangeRouteRequest,
    CheckInRequest,
    QueryCreateRequest,
    QueryResponseCreateRequest,
    QueryStatusUpdateRequest,
    QueryTransferRequest,
)
from ..triage import build_concise_summary, detect_category_and_priority, search_knowledge_docs

router = APIRouter(prefix="/api/queries", tags=["Queries & Smart Routing"])

SLA_HOURS_BY_PRIORITY = {"Urgent": 4, "High": 24, "Normal": 48}
SENSITIVE_CATEGORIES = {"mental_health", "safety_conduct", "fees", "scholarships", "navigator"}


def generate_ticket_alias() -> str:
    return f"Anon-#{secrets.token_hex(3).upper()}"


def compute_first_contact_promise(priority: str, is_clinical_or_urgent: bool, now: Optional[datetime] = None):
    now = now or datetime.utcnow()
    if priority == "Urgent" or is_clinical_or_urgent:
        # Urgent and clinical items ignore business hours (4 hours flat)
        target = now + timedelta(hours=4)
        if target.date() == now.date():
            label = f"Today by {target.strftime('%I:%M %p').lstrip('0')}"
        else:
            label = target.strftime("%a, %I:%M %p").replace(" 0", " ")
        return target, label

    # Standard: 1 working day (Mon-Sat 9 AM - 5 PM)
    candidate = now + timedelta(days=1)
    while candidate.weekday() == 6:  # Skip Sunday
        candidate += timedelta(days=1)
    if candidate.hour < 9:
        candidate = candidate.replace(hour=10, minute=0, second=0, microsecond=0)
    elif candidate.hour >= 17:
        candidate = (candidate + timedelta(days=1)).replace(hour=10, minute=0, second=0, microsecond=0)
        if candidate.weekday() == 6:
            candidate += timedelta(days=1)
    label = candidate.strftime("%a, %I:%M %p").replace(" 0", " ")
    return candidate, label


def generate_unique_ticket_code(db: Session, year: int = 2026) -> str:
    """Return the next unused CB-<year>-<seq> ticket code without colliding on gaps or deletions."""
    prefix = f"CB-{year}-"
    existing_codes = [c[0] for c in db.query(Query.ticket_code).all() if c[0]]
    max_seq = 100
    for code in existing_codes:
        if code.startswith(prefix):
            tail = code[len(prefix):]
            if tail.isdigit():
                max_seq = max(max_seq, int(tail))
    seq = max(max_seq + 1, db.query(Query).count() + 101)
    while db.query(Query.id).filter(Query.ticket_code == f"{prefix}{seq}").first():
        seq += 1
    return f"{prefix}{seq}"


def _student_status_label(q: Query) -> str:
    has_official_reply = any(r.is_official for r in (q.responses or []))
    if q.status == "resolved" or q.first_contact_at is not None and (
        q.checkin_due_at and datetime.utcnow() >= q.checkin_due_at
    ):
        if q.checkin_status in ("yes", "partly", "no") and q.status == "resolved":
            return "How did it go?"
        if q.status == "resolved":
            return "How did it go?"
    if q.status == "in_progress" or has_official_reply or q.first_contact_at is not None:
        return "Someone's been in touch"
    if q.status == "assigned" or q.routed_department_id or q.primary_service_id:
        return "Matched"
    return "Received"


def _neutral_notification_message(ticket_code: str, is_sensitive: bool, default_msg: str) -> str:
    if is_sensitive:
        return f"There is a private update on support request {ticket_code}. Sign in to CampusBridge to view it."
    return default_msg


def _notify_crisis_responders(db: Session, query_obj: Query):
    """Notify every counsellor and on-duty crisis contact without leaking sensitive message text."""
    counsellors = (
        db.query(User)
        .join(Role, User.role_id == Role.id)
        .filter(Role.name == "counsellor", User.is_active == True)
        .all()
    )
    notified_ids = set()
    for c in counsellors:
        notified_ids.add(c.id)
        db.add(
            Notification(
                user_id=c.id,
                title=f"Urgent Wellbeing Request: {query_obj.ticket_code}",
                message=f"An urgent confidential support request ({query_obj.ticket_code}) needs immediate callback attention.",
                notif_type="query",
                link_path="/staff-dashboard",
            )
        )
    if query_obj.assigned_to_id and query_obj.assigned_to_id not in notified_ids:
        db.add(
            Notification(
                user_id=query_obj.assigned_to_id,
                title=f"Urgent Wellbeing Request: {query_obj.ticket_code}",
                message=f"An urgent confidential support request ({query_obj.ticket_code}) needs immediate callback attention.",
                notif_type="query",
                link_path="/staff-dashboard",
            )
        )


def evaluate_auto_escalations(db: Session) -> list:
    """Escalate unresponded tickets whose age exceeds their SLA or missed their first-contact promise."""
    now = datetime.utcnow()
    open_queries = (
        db.query(Query)
        .options(
            joinedload(Query.category),
            joinedload(Query.routed_department),
            joinedload(Query.responses),
        )
        .filter(Query.status.in_(["received", "assigned"]), Query.is_escalated == False)
        .all()
    )

    admin_user = (
        db.query(User)
        .join(Role, User.role_id == Role.id)
        .filter(Role.name == "admin")
        .first()
    )
    escalated = []

    for q in open_queries:
        has_official_reply = any(r.is_official for r in q.responses)
        if has_official_reply:
            continue

        sla_hrs = q.sla_hours or SLA_HOURS_BY_PRIORITY.get(q.priority, 48)
        elapsed_hrs = (now - q.created_at).total_seconds() / 3600.0
        missed_promise = q.first_contact_promise_at is not None and now > q.first_contact_promise_at
        if elapsed_hrs < sla_hrs and not missed_promise:
            continue

        prev_priority = q.priority
        if q.priority == "Normal":
            q.priority = "High"
        elif q.priority == "High":
            q.priority = "Urgent"

        cat_slug = q.category.slug if q.category else ""
        is_clinical = cat_slug == "mental_health"
        is_sensitive = bool(q.category and q.category.is_sensitive) or cat_slug in SENSITIVE_CATEGORIES
        q.is_escalated = True
        q.escalated_at = now
        q.escalation_reason = (
            f"Auto-escalated after {int(elapsed_hrs)}h without response "
            f"(missed promise / {sla_hrs}h {prev_priority} window; upgraded to {q.priority})."
        )
        if not is_clinical and admin_user:
            q.escalated_to_id = admin_user.id

        db.add(
            Notification(
                user_id=q.student_id,
                title=f"Support Follow-Up Escalated: {q.ticket_code}",
                message=_neutral_notification_message(
                    q.ticket_code,
                    is_sensitive,
                    f"Your request {q.ticket_code} exceeded the response promise and was prioritized.",
                ),
                notif_type="query",
                link_path="/get-support",
            )
        )
        if q.assigned_to_id:
            db.add(
                Notification(
                    user_id=q.assigned_to_id,
                    title=f"Response Window Missed: {q.ticket_code}",
                    message=f"Ticket {q.ticket_code} has been escalated for prompt follow-up.",
                    notif_type="query",
                    link_path="/staff-dashboard",
                )
            )
        if not is_clinical and admin_user and admin_user.id != q.assigned_to_id:
            db.add(
                Notification(
                    user_id=admin_user.id,
                    title=f"Auto-Escalated Ticket: {q.ticket_code}",
                    message=f"{q.routed_department.name if q.routed_department else 'Department'}: {q.ticket_code} exceeded response window.",
                    notif_type="query",
                    link_path="/admin-analytics",
                )
            )
        escalated.append(q.ticket_code)

    if escalated:
        db.commit()
    return escalated


def _can_staff_view_query(user: User, q: Query) -> bool:
    role = user.role.name
    is_sensitive = bool(q.category and q.category.is_sensitive)
    cat_slug = q.category.slug if q.category else ""

    if role == "counsellor":
        return cat_slug == "mental_health"
    if role == "staff":
        if cat_slug == "mental_health":
            return False
        if cat_slug == "safety_conduct":
            return bool(user.department and user.department.code == "ANTI_RAGGING")
        if cat_slug == "navigator":
            return bool(user.department and user.department.code == "STUDENT_SUPPORT")
        if user.department_id and q.routed_department_id:
            if user.department.code == "ACCOUNTS":
                return cat_slug in ("fees", "scholarships")
            return q.routed_department_id == user.department_id or q.assigned_to_id == user.id
        return not is_sensitive
    if role == "admin":
        return cat_slug != "mental_health"
    if role == "mentor":
        # Mentors NEVER see safety_conduct, clinical, navigator, or sensitive tickets
        return (
            q.triage_level == 2
            and not is_sensitive
            and cat_slug not in ("safety_conduct", "navigator")
        )
    return False


def _is_eligible_assignee(target_user: User, q: Query) -> bool:
    if not target_user or not target_user.is_active:
        return False
    role_name = target_user.role.name
    if role_name not in ("staff", "counsellor"):
        return False
    cat_slug = q.category.slug if q.category else ""
    dept_code = target_user.department.code if target_user.department else ""
    if cat_slug == "mental_health":
        return role_name == "counsellor"
    if cat_slug == "safety_conduct":
        return dept_code == "ANTI_RAGGING"
    if cat_slug in ("fees", "scholarships"):
        return dept_code == "ACCOUNTS"
    if q.routed_department_id and target_user.department_id:
        return target_user.department_id == q.routed_department_id
    return True


def _serialize_query(q: Query, viewer: User) -> dict:
    is_owner = q.student_id == viewer.id
    hide_identity = q.is_anonymous and not q.identity_revealed and not is_owner
    per_ticket_alias = q.ticket_anon_alias or f"Anon-#{q.id:04X}"
    student_display = per_ticket_alias if hide_identity else q.student.full_name
    student_meta = (
        "Verified Campus Member (Identity Protected)"
        if hide_identity
        else (
            f"{q.student.student_profile.branch} · Year {q.student.student_profile.year}"
            if q.student.student_profile
            else q.student.designation
        )
    )

    # Tell-it-once consented handoff: if approved_summary exists, staff see only approved_summary;
    # raw original description stays private to the student!
    has_consented_summary = bool(q.approved_summary and q.approved_summary.strip())
    visible_description = q.description if is_owner else (q.approved_summary if has_consented_summary else q.description)

    return {
        "id": q.id,
        "ticket_code": q.ticket_code,
        "title": q.title,
        "description": visible_description,
        "approved_summary": q.approved_summary or q.ai_summary,
        "has_consented_handoff": has_consented_summary,
        "contact_preference": q.contact_preference or "portal",
        "route_reason": q.route_reason or "",
        "ai_summary": q.approved_summary or q.ai_summary,
        "triage_level": q.triage_level,
        "priority": q.priority,
        "status": q.status,
        "student_status": _student_status_label(q),
        "risk_flag": bool(q.risk_flag),
        "risk_level": q.risk_level or "none",
        "is_anonymous": q.is_anonymous,
        "identity_revealed": q.identity_revealed,
        "is_identity_hidden_for_viewer": hide_identity,
        "student_display": student_display,
        "student_meta": student_meta,
        "category": {
            "id": q.category.id,
            "slug": q.category.slug,
            "name": q.category.name,
            "is_sensitive": q.category.is_sensitive,
        }
        if q.category
        else None,
        "routed_department": {
            "id": q.routed_department.id,
            "code": q.routed_department.code,
            "name": q.routed_department.name,
            "office_location": q.routed_department.office_location,
        }
        if q.routed_department
        else None,
        "primary_service": {
            "id": q.primary_service.id,
            "name": q.primary_service.name,
            "contact_channel": q.primary_service.contact_channel,
            "location": q.primary_service.location,
            "current_wait_days": q.primary_service.current_wait_days,
        }
        if q.primary_service
        else None,
        "secondary_service": {
            "id": q.secondary_service.id,
            "name": q.secondary_service.name,
            "contact_channel": q.secondary_service.contact_channel,
            "location": q.secondary_service.location,
        }
        if q.secondary_service
        else None,
        "assigned_to": {
            "id": q.assigned_to.id,
            "full_name": q.assigned_to.full_name,
            "designation": q.assigned_to.designation,
            "role_display": q.assigned_to.role.display_name if q.assigned_to.role else "Staff",
        }
        if q.assigned_to
        else None,
        "owner_name": q.assigned_to.full_name if q.assigned_to else None,
        "owner_role": (
            q.assigned_to.designation or (q.assigned_to.role.display_name if q.assigned_to.role else "Staff")
        )
        if q.assigned_to
        else None,
        "owner_unassigned_label": (
            f"Unassigned – Navigator will assign by {q.first_contact_promise_label or 'next working day'}"
            if not q.assigned_to
            else None
        ),
        "redirect_count": q.redirect_count or 0,
        "branch_context": q.branch_context,
        "year_context": q.year_context,
        "subject_context": q.subject_context,
        "official_source_ref": q.official_source_ref,
        "first_contact_promise_at": q.first_contact_promise_at.isoformat() if q.first_contact_promise_at else None,
        "first_contact_promise_label": q.first_contact_promise_label or "",
        "first_contact_at": q.first_contact_at.isoformat() if q.first_contact_at else None,
        "checkin_due_at": q.checkin_due_at.isoformat() if q.checkin_due_at else None,
        "checkin_status": q.checkin_status or "pending",
        "checkin_note": q.checkin_note or "",
        "request_kind": q.request_kind or "standard",
        "routed_from_query_id": q.routed_from_query_id,
        "sla_hours": q.sla_hours,
        "is_escalated": bool(q.is_escalated),
        "escalated_at": q.escalated_at.isoformat() if q.escalated_at else None,
        "escalation_reason": q.escalation_reason or "",
        "hours_open": round((datetime.utcnow() - q.created_at).total_seconds() / 3600.0, 1),
        "created_at": q.created_at.isoformat(),
        "updated_at": q.updated_at.isoformat() if q.updated_at else q.created_at.isoformat(),
        "responses": [
            {
                "id": r.id,
                "message": r.message,
                "is_official": r.is_official,
                "attachment_label": r.attachment_label,
                "responder_name": (
                    per_ticket_alias
                    if (r.responder_id == q.student_id and hide_identity)
                    else r.responder.full_name
                ),
                "responder_role": (
                    "Student"
                    if r.responder_id == q.student_id
                    else (r.responder.designation or r.responder.role.display_name)
                ),
                "created_at": r.created_at.isoformat(),
            }
            for r in q.responses
        ],
        "feedback": {
            "id": q.feedback.id,
            "resolution_status": q.feedback.resolution_status,
            "rating": q.feedback.rating,
            "comment": q.feedback.comment,
            "created_at": q.feedback.created_at.isoformat(),
        }
        if q.feedback
        else None,
    }


@router.get("/categories")
def list_categories(db: Session = Depends(get_db)):
    cats = db.query(QueryCategory).options(joinedload(QueryCategory.default_department)).all()
    return [
        {
            "id": c.id,
            "slug": c.slug,
            "name": c.name,
            "description": c.description,
            "is_sensitive": c.is_sensitive,
            "department_name": c.default_department.name if c.default_department else "General Admin",
        }
        for c in cats
    ]


@router.get("/eligible-assignees/{query_id}")
def list_eligible_assignees(
    query_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role.name not in ("staff", "counsellor", "admin"):
        raise HTTPException(status_code=403, detail="Staff access required.")
    q = db.query(Query).options(joinedload(Query.category)).filter(Query.id == query_id).first()
    if not q:
        raise HTTPException(status_code=404, detail="Query not found.")
    candidates = (
        db.query(User)
        .options(joinedload(User.role), joinedload(User.department))
        .filter(User.is_active == True)
        .all()
    )
    return [
        {
            "id": u.id,
            "full_name": u.full_name,
            "designation": u.designation,
            "role": u.role.name,
            "department": u.department.name if u.department else None,
        }
        for u in candidates
        if _is_eligible_assignee(u, q)
    ]


@router.post("")
def create_query(
    payload: QueryCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.category_slug == "medical":
        raise HTTPException(
            status_code=400,
            detail="Medical Centre is direct walk-in/phone access — no ticket is created. For missed-exam medical certificates, use Exam Cell / General Administration.",
        )

    combined_text = f"{payload.title}. {payload.description} {payload.subject_context or ''}"
    risk = screen_risk(combined_text)

    # P0 Fix: safety screen runs FIRST and overrides any student-chosen category or priority
    if risk["level"] == "imminent":
        detected_slug = "mental_health"
        priority = "Urgent"
        triage_level = 4
        risk_flag = True
    else:
        detected_slug, detected_priority, triage_level = detect_category_and_priority(
            combined_text, payload.category_slug
        )
        # P0 Fix: ignore client-supplied priority for students
        if current_user.role.name == "student":
            priority = detected_priority
        else:
            priority = payload.priority if payload.priority in ("Normal", "High", "Urgent") else detected_priority
        if detected_priority == "Urgent":
            priority = "Urgent"
        risk_flag = risk["level"] == "concern"

    category = db.query(QueryCategory).filter(QueryCategory.slug == detected_slug).first()
    if not category:
        category = db.query(QueryCategory).first()

    # Determine department from primary_service if provided (unless safety override triggered)
    primary_svc = None
    secondary_svc = None
    if risk["level"] != "imminent" and payload.primary_service_id:
        primary_svc = db.query(SupportService).filter(SupportService.id == payload.primary_service_id).first()
    if risk["level"] != "imminent" and payload.secondary_service_id:
        secondary_svc = db.query(SupportService).filter(SupportService.id == payload.secondary_service_id).first()

    if risk["level"] == "imminent":
        primary_svc = db.query(SupportService).filter(SupportService.slug == "crisis_line_24x7").first()
        dept = db.query(Department).filter(Department.code == "WELLBEING").first()
    elif primary_svc and primary_svc.department_code:
        dept = db.query(Department).filter(Department.code == primary_svc.department_code).first()
        if not dept:
            dept = category.default_department if category else db.query(Department).first()
    else:
        dept = category.default_department if category else db.query(Department).first()

    assignee = None
    if dept:
        assignee = (
            db.query(User)
            .join(Role, User.role_id == Role.id)
            .filter(
                User.department_id == dept.id,
                User.id != current_user.id,
                User.is_active == True,
                Role.name.in_(["staff", "counsellor", "admin"]),
            )
            .first()
        )

    profile = current_user.student_profile
    branch_ctx = payload.branch_context or (profile.branch if profile else "")
    year_ctx = payload.year_context or (profile.year if profile else None)

    docs = search_knowledge_docs(db, combined_text, detected_slug) if risk["level"] != "imminent" else []
    official_ref = f"{docs[0].source_code} — {docs[0].title}" if docs else ""

    summary = build_concise_summary(
        f"{payload.title}: {payload.description}",
        category.name if category else "General",
        branch_ctx,
        year_ctx,
        payload.subject_context or "",
    )

    approved_summary = (payload.approved_summary or "").strip()
    if risk["level"] == "imminent" and not approved_summary:
        approved_summary = "Urgent wellbeing check-in requested. Student needs immediate callback from Counselling team."

    is_clinical = detected_slug in ("mental_health", "safety_conduct") or risk["level"] == "imminent"
    promise_dt, promise_label = compute_first_contact_promise(priority, is_clinical)
    sla_hours = 4 if (priority == "Urgent" or risk["level"] == "imminent") else SLA_HOURS_BY_PRIORITY.get(priority, 24)

    ticket_code = generate_unique_ticket_code(db)
    per_ticket_alias = generate_ticket_alias()
    is_sensitive = bool(category and category.is_sensitive) or detected_slug in SENSITIVE_CATEGORIES

    new_query = Query(
        ticket_code=ticket_code,
        student_id=current_user.id,
        category_id=category.id,
        routed_department_id=dept.id if dept else None,
        assigned_to_id=assignee.id if assignee else None,
        title=payload.title.strip(),
        description=payload.description.strip(),
        ai_summary=summary,
        approved_summary=approved_summary,
        contact_preference=payload.contact_preference or "portal",
        shared_service_ids=json.dumps(payload.shared_service_ids or []),
        route_reason=(payload.route_reason or "").strip(),
        primary_service_id=primary_svc.id if primary_svc else None,
        secondary_service_id=secondary_svc.id if secondary_svc else None,
        first_contact_promise_at=promise_dt,
        first_contact_promise_label=promise_label,
        triage_level=triage_level,
        priority=priority,
        status="assigned" if assignee else "received",
        risk_flag=risk_flag,
        risk_level=risk["level"],
        is_anonymous=payload.is_anonymous,
        ticket_anon_alias=per_ticket_alias,
        branch_context=branch_ctx,
        year_context=year_ctx,
        subject_context=payload.subject_context or "",
        official_source_ref=official_ref,
        sla_hours=sla_hours,
    )
    db.add(new_query)
    db.flush()

    # Notifications never contain sensitive preview text
    db.add(
        Notification(
            user_id=current_user.id,
            title=f"Support Request {ticket_code} Received",
            message=_neutral_notification_message(
                ticket_code,
                is_sensitive,
                f"Your query was matched to {dept.name if dept else 'Support Desk'}. Expected first contact: {promise_label}.",
            ),
            notif_type="query",
            link_path="/get-support",
        )
    )

    if risk["level"] == "imminent":
        _notify_crisis_responders(db, new_query)
    elif assignee:
        db.add(
            Notification(
                user_id=assignee.id,
                title=f"New {priority} Support Handoff: {ticket_code}",
                message=_neutral_notification_message(
                    ticket_code,
                    is_sensitive,
                    approved_summary or summary,
                ),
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
    return _serialize_query(created, current_user)


@router.get("/mine")
def list_my_queries(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    evaluate_auto_escalations(db)
    queries = (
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
        .filter(Query.student_id == current_user.id)
        .order_by(Query.created_at.desc())
        .all()
    )
    return [_serialize_query(q, current_user) for q in queries]


@router.get("/inbox")
def list_staff_inbox(
    status_filter: Optional[str] = FastQuery(default=None),
    priority_filter: Optional[str] = FastQuery(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role.name == "student":
        raise HTTPException(status_code=403, detail="Staff or Mentor role required for routing inbox.")

    evaluate_auto_escalations(db)
    queries = (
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
        .order_by(Query.created_at.desc())
        .all()
    )

    visible = [q for q in queries if _can_staff_view_query(current_user, q)]
    if status_filter and status_filter != "all":
        visible = [q for q in visible if q.status == status_filter]
    if priority_filter and priority_filter != "all":
        visible = [q for q in visible if q.priority == priority_filter]

    priority_rank = {"Urgent": 0, "High": 1, "Normal": 2}
    visible.sort(
        key=lambda q: (
            not q.risk_flag,
            not q.is_escalated,
            priority_rank.get(q.priority, 3),
            -q.created_at.timestamp(),
        )
    )
    return [_serialize_query(q, current_user) for q in visible]


@router.post("/run-escalation-check")
def trigger_escalation_sweep(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role.name not in ("admin", "staff", "counsellor"):
        raise HTTPException(status_code=403, detail="Staff or Admin role required.")
    escalated_codes = evaluate_auto_escalations(db)
    return {"ok": True, "escalated_count": len(escalated_codes), "escalated_tickets": escalated_codes}


@router.post("/{query_id}/simulate-overdue")
def simulate_ticket_overdue(
    query_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Demo helper: ages an open ticket past its SLA/promise and runs auto-escalation immediately."""
    if current_user.role.name not in ("admin", "staff", "counsellor"):
        raise HTTPException(status_code=403, detail="Staff or Admin role required.")
    q = db.query(Query).filter(Query.id == query_id).first()
    if not q:
        raise HTTPException(status_code=404, detail="Query not found.")
    sla_hrs = q.sla_hours or SLA_HOURS_BY_PRIORITY.get(q.priority, 48)
    q.created_at = datetime.utcnow() - timedelta(hours=sla_hrs + 3)
    q.first_contact_promise_at = datetime.utcnow() - timedelta(hours=2)
    if q.status == "resolved":
        q.status = "assigned"
    q.is_escalated = False
    db.commit()
    escalated_codes = evaluate_auto_escalations(db)
    return {"ok": True, "escalated_tickets": escalated_codes}


@router.patch("/{query_id}/status")
def update_query_status(
    query_id: int,
    payload: QueryStatusUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = (
        db.query(Query)
        .options(
            joinedload(Query.student).joinedload(User.student_profile),
            joinedload(Query.category),
            joinedload(Query.routed_department),
        )
        .filter(Query.id == query_id)
        .first()
    )
    if not q:
        raise HTTPException(status_code=404, detail="Query not found.")
    if current_user.role.name == "student" or not _can_staff_view_query(current_user, q):
        raise HTTPException(status_code=403, detail="Not authorised to update this query.")

    if payload.status not in ("received", "assigned", "in_progress", "resolved"):
        raise HTTPException(status_code=400, detail="Invalid status.")

    if payload.assigned_to_id is not None:
        target = (
            db.query(User)
            .options(joinedload(User.role), joinedload(User.department))
            .filter(User.id == payload.assigned_to_id)
            .first()
        )
        if not target or not _is_eligible_assignee(target, q):
            raise HTTPException(
                status_code=400,
                detail="Invalid assignee: must be active staff, counsellor, or medical staff in an eligible department.",
            )
        q.assigned_to_id = target.id
    elif not q.assigned_to_id:
        q.assigned_to_id = current_user.id

    q.status = payload.status
    if payload.priority in ("Normal", "High", "Urgent"):
        q.priority = payload.priority
    q.updated_at = datetime.utcnow()

    is_sensitive = bool(q.category and q.category.is_sensitive) or (q.category and q.category.slug in SENSITIVE_CATEGORIES)
    db.add(
        Notification(
            user_id=q.student_id,
            title=f"{q.ticket_code} Status Update",
            message=_neutral_notification_message(
                q.ticket_code,
                is_sensitive,
                f"Your request '{q.title}' is now {payload.status.replace('_', ' ')}.",
            ),
            notif_type="query",
            link_path="/get-support",
        )
    )
    db.commit()
    db.refresh(q)
    return _serialize_query(q, current_user)


@router.post("/{query_id}/responses")
def add_query_response(
    query_id: int,
    payload: QueryResponseCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = (
        db.query(Query)
        .options(
            joinedload(Query.student).joinedload(User.student_profile),
            joinedload(Query.category),
            joinedload(Query.routed_department),
        )
        .filter(Query.id == query_id)
        .first()
    )
    if not q:
        raise HTTPException(status_code=404, detail="Query not found.")

    is_owner = q.student_id == current_user.id
    if not is_owner and not _can_staff_view_query(current_user, q):
        raise HTTPException(status_code=403, detail="Not authorised to reply to this query.")

    now = datetime.utcnow()
    # P0 Fix: screen EVERY student reply for crisis risk!
    triggered_crisis = False
    if is_owner:
        reply_risk = screen_risk(payload.message)
        if reply_risk["level"] == "imminent":
            triggered_crisis = True
            mh_cat = db.query(QueryCategory).filter(QueryCategory.slug == "mental_health").first()
            wellbeing_dept = db.query(Department).filter(Department.code == "WELLBEING").first()
            counsellor = (
                db.query(User)
                .join(Role, User.role_id == Role.id)
                .filter(Role.name == "counsellor", User.is_active == True)
                .first()
            )
            if mh_cat:
                q.category_id = mh_cat.id
            if wellbeing_dept:
                q.routed_department_id = wellbeing_dept.id
            if counsellor:
                q.assigned_to_id = counsellor.id
            q.priority = "Urgent"
            q.triage_level = 4
            q.risk_flag = True
            q.risk_level = "imminent"
            q.sla_hours = 4
            promise_dt, promise_label = compute_first_contact_promise("Urgent", True, now)
            q.first_contact_promise_at = promise_dt
            q.first_contact_promise_label = promise_label
        elif reply_risk["level"] == "concern" and q.risk_level == "none":
            q.risk_flag = True
            q.risk_level = "concern"
            if q.priority == "Normal":
                q.priority = "High"

    resp = QueryResponse(
        query_id=q.id,
        responder_id=current_user.id,
        message=payload.message.strip(),
        is_official=not is_owner,
        attachment_label=payload.attachment_label or "",
    )
    db.add(resp)
    q.updated_at = now

    if not is_owner:
        if q.first_contact_at is None:
            q.first_contact_at = now
            q.checkin_due_at = now + timedelta(days=3)
        if q.status in ("received", "assigned"):
            q.status = "in_progress"
            if not q.assigned_to_id:
                q.assigned_to_id = current_user.id

    is_sensitive = bool(q.category and q.category.is_sensitive) or (q.category and q.category.slug in SENSITIVE_CATEGORIES) or triggered_crisis

    if triggered_crisis:
        _notify_crisis_responders(db, q)
    else:
        target_user_id = q.student_id if not is_owner else (q.assigned_to_id or q.student_id)
        if target_user_id != current_user.id:
            db.add(
                Notification(
                    user_id=target_user_id,
                    title=f"New Update on {q.ticket_code}",
                    message=_neutral_notification_message(
                        q.ticket_code,
                        is_sensitive,
                        payload.message.strip()[:140],
                    ),
                    notif_type="query",
                    link_path="/get-support" if target_user_id == q.student_id else "/staff-dashboard",
                )
            )

    db.commit()
    updated = (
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
        .filter(Query.id == query_id)
        .first()
    )
    data = _serialize_query(updated, current_user)
    if triggered_crisis:
        data["safety_alert"] = {
            "level": "imminent",
            "crisis_contacts": [
                {"name": "Tele-MANAS (24/7 National Helpline)", "phone": "14416 / 1-800-891-4416", "is_demo": False},
                {"name": "Campus 24/7 Crisis & Counselling Line (Demo)", "phone": "Ext. 5555 · +91-80-4000-5555", "is_demo": True},
            ],
        }
    return data


@router.post("/{query_id}/reveal-identity")
def reveal_identity(
    query_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(Query).filter(Query.id == query_id).first()
    if not q or q.student_id != current_user.id:
        raise HTTPException(status_code=403, detail="Only the query author can reveal their identity.")
    q.identity_revealed = True
    q.updated_at = datetime.utcnow()
    if q.assigned_to_id:
        db.add(
            Notification(
                user_id=q.assigned_to_id,
                title=f"Identity Shared on {q.ticket_code}",
                message=f"The student on {q.ticket_code} chose to share their name for follow-up.",
                notif_type="query",
                link_path="/staff-dashboard",
            )
        )
    db.commit()
    return {"ok": True, "identity_revealed": True}


@router.patch("/{query_id}/route")
def change_query_route(
    query_id: int,
    payload: ChangeRouteRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(Query).options(joinedload(Query.category)).filter(Query.id == query_id).first()
    if not q or q.student_id != current_user.id:
        raise HTTPException(status_code=403, detail="Only the student owner can change the route.")
    if q.risk_level == "imminent":
        raise HTTPException(status_code=400, detail="Urgent safety requests stay routed to Crisis & Counselling support.")

    svc = db.query(SupportService).filter(SupportService.id == payload.service_id).first()
    if not svc:
        raise HTTPException(status_code=404, detail="Support service not found.")

    q.primary_service_id = svc.id
    if payload.reason:
        q.route_reason = payload.reason.strip()
    else:
        q.route_reason = f"Student selected route: {svc.name}."

    if svc.department_code:
        dept = db.query(Department).filter(Department.code == svc.department_code).first()
        if dept:
            q.routed_department_id = dept.id
            assignee = (
                db.query(User)
                .join(Role, User.role_id == Role.id)
                .filter(
                    User.department_id == dept.id,
                    User.is_active == True,
                    Role.name.in_(["staff", "counsellor", "admin"]),
                )
                .first()
            )
            if assignee:
                q.assigned_to_id = assignee.id
                q.status = "assigned"
    q.updated_at = datetime.utcnow()
    db.commit()
    return {"ok": True, "primary_service_id": svc.id, "service_name": svc.name}


@router.post("/{query_id}/checkin")
def submit_checkin(
    query_id: int,
    payload: CheckInRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(Query).options(joinedload(Query.category)).filter(Query.id == query_id).first()
    if not q or q.student_id != current_user.id:
        raise HTTPException(status_code=403, detail="Only the student owner can submit a check-in.")
    if payload.outcome not in ("yes", "partly", "no"):
        raise HTTPException(status_code=400, detail="Outcome must be 'yes', 'partly', or 'no'.")

    q.checkin_status = payload.outcome
    q.checkin_note = (payload.note or "").strip()
    q.updated_at = datetime.utcnow()

    if payload.outcome == "no":
        # Reopen routing so student gets another match
        q.status = "assigned"
        q.priority = "High" if q.priority == "Normal" else q.priority
        promise_dt, promise_label = compute_first_contact_promise(q.priority, q.risk_flag)
        q.first_contact_promise_at = promise_dt
        q.first_contact_promise_label = promise_label
        if q.assigned_to_id:
            db.add(
                Notification(
                    user_id=q.assigned_to_id,
                    title=f"Follow-up Needed: {q.ticket_code}",
                    message=f"Check-in indicated support is still needed on {q.ticket_code}.",
                    notif_type="query",
                    link_path="/staff-dashboard",
                )
            )
    else:
        q.status = "resolved"

    db.commit()
    return {"ok": True, "checkin_status": q.checkin_status, "status": q.status}


@router.post("/{query_id}/fast-forward-checkin")
def fast_forward_checkin_demo(
    query_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Demo helper: fast-forwards 3-day check-in window and posts an automated check-in follow-up message."""
    q = (
        db.query(Query)
        .options(joinedload(Query.responses), joinedload(Query.routed_department))
        .filter(Query.id == query_id)
        .first()
    )
    if not q or (q.student_id != current_user.id and current_user.role.name not in ("admin", "staff", "counsellor")):
        raise HTTPException(status_code=403, detail="Not authorised.")
    now = datetime.utcnow()
    q.first_contact_at = q.first_contact_at or (now - timedelta(days=3, hours=1))
    q.checkin_due_at = now - timedelta(minutes=5)
    if q.status in ("received", "assigned"):
        q.status = "in_progress"

    # Always post an automated 3-day follow-up message if not already posted
    has_checkin_msg = any((r.attachment_label or "") == "3-Day Check-In" for r in q.responses)
    if not has_checkin_msg:
        responder_id = q.assigned_to_id or current_user.id
        dept_name = q.routed_department.name if q.routed_department else "the support desk"
        if len(q.responses) == 0:
            msg = (
                f"3-Day Automated Check-In: It has been 3 days since your request was matched to {dept_name}, "
                "and we haven't seen a staff reply yet. Even if the problem is still unresolved, please tell us "
                "below ('Yes', 'Partly', or 'No — Reopen routing') so we can escalate or connect you to another person."
            )
        elif q.status != "resolved":
            msg = (
                f"3-Day Automated Check-In: It has been 3 days since your request was picked up by {dept_name}. "
                "Your issue is still marked open — did you get what you needed, or would you like us to escalate?"
            )
        else:
            msg = (
                "3-Day Automated Check-In: It has been 3 days since this was resolved. "
                "Did the support fully solve your problem?"
            )
        db.add(
            QueryResponse(
                query_id=q.id,
                responder_id=responder_id,
                message=msg,
                is_official=True,
                attachment_label="3-Day Check-In",
            )
        )
        db.add(
            Notification(
                user_id=q.student_id,
                title=f"3-Day Check-In on {q.ticket_code}",
                message="It has been 3 days — let us know if your issue was resolved or still needs attention.",
                notif_type="query",
                link_path="/get-support",
            )
        )

    db.commit()
    return {"ok": True, "checkin_due_at": q.checkin_due_at.isoformat()}


@router.post("/{query_id}/transfer")
def transfer_query_with_history(
    query_id: int,
    payload: QueryTransferRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Any staff/counsellor/admin who can view the query can transfer it to an eligible SupportService.
    Preserves the student's approved_summary and full timeline, appends a plain-language transfer entry,
    increments redirect_count, notifies the student with neutral text, and alerts the new handler.
    """
    if current_user.role.name not in ("staff", "counsellor", "admin"):
        raise HTTPException(status_code=403, detail="Staff access required to transfer requests.")

    q = (
        db.query(Query)
        .options(
            joinedload(Query.student).joinedload(User.student_profile),
            joinedload(Query.category),
            joinedload(Query.routed_department),
            joinedload(Query.primary_service),
            joinedload(Query.secondary_service),
            joinedload(Query.assigned_to),
            joinedload(Query.responses).joinedload(QueryResponse.responder).joinedload(User.role),
            joinedload(Query.feedback),
        )
        .filter(Query.id == query_id)
        .first()
    )
    if not q:
        raise HTTPException(status_code=404, detail="Query not found.")
    if not _can_staff_view_query(current_user, q):
        raise HTTPException(status_code=403, detail="Not authorised to transfer this request.")

    target_svc = db.query(SupportService).filter(SupportService.id == payload.target_service_id).first()
    if not target_svc:
        raise HTTPException(status_code=404, detail="Target support service not found.")

    # Eligibility validation
    if getattr(target_svc, "access_type", "request") == "direct":
        raise HTTPException(
            status_code=400,
            detail=f"{target_svc.name} uses direct walk-in/phone access and cannot receive queue transfers.",
        )
    if target_svc.slug == "peer_mentors" or not target_svc.department_code:
        raise HTTPException(
            status_code=400,
            detail=f"{target_svc.name} is not an eligible staff transfer queue.",
        )

    cat_slug = q.category.slug if q.category else ""
    if (q.risk_level == "imminent" or cat_slug == "mental_health") and target_svc.department_code != "WELLBEING":
        raise HTTPException(
            status_code=400,
            detail="Urgent mental health or crisis requests must stay within Counselling & Wellbeing services.",
        )
    if cat_slug == "safety_conduct" and target_svc.department_code not in ("ANTI_RAGGING", "WELLBEING"):
        raise HTTPException(
            status_code=400,
            detail="Safety & conduct reports can only be transferred within Anti-Ragging/ICC or Counselling.",
        )

    target_dept = db.query(Department).filter(Department.code == target_svc.department_code).first()
    if not target_dept:
        raise HTTPException(status_code=400, detail="Destination department is not configured.")

    new_assignee = (
        db.query(User)
        .join(Role, User.role_id == Role.id)
        .filter(
            User.department_id == target_dept.id,
            User.is_active == True,
            Role.name.in_(["staff", "counsellor", "admin"]),
        )
        .first()
    )
    if not new_assignee:
        raise HTTPException(status_code=400, detail="No active eligible handler found in destination office.")

    from_office = (
        q.primary_service.name
        if q.primary_service
        else (q.routed_department.name if q.routed_department else "Previous Office")
    )
    to_office = target_svc.name

    # Update category cleanly for non-clinical/non-ICC transfers so receiving inbox filter matches
    slug_to_cat = {
        "counselling_centre": "mental_health",
        "scholarship_cell": "scholarships",
        "accounts_fees": "fees",
        "hostel_office": "hostel",
        "academic_advisor": "academics",
        "anti_ragging_icc": "safety_conduct",
        "support_navigator": "navigator",
        "exam_cell": "administration",
        "disability_support": "administration",
        "student_welfare_dean": "administration",
    }
    if cat_slug not in ("mental_health", "safety_conduct"):
        new_cat_slug = slug_to_cat.get(target_svc.slug, "administration")
        new_cat = db.query(QueryCategory).filter(QueryCategory.slug == new_cat_slug).first()
        if new_cat:
            q.category_id = new_cat.id

    # Preserve approved summary + full timeline, increment redirect_count
    if not q.approved_summary and q.ai_summary:
        q.approved_summary = q.ai_summary
    q.primary_service_id = target_svc.id
    q.routed_department_id = target_dept.id
    q.assigned_to_id = new_assignee.id
    q.redirect_count = (q.redirect_count or 0) + 1
    q.status = "assigned"
    q.route_reason = f"Transferred from {from_office} to {to_office}." + (
        f" Reason: {payload.reason.strip()}" if (payload.reason or "").strip() else ""
    )

    is_clinical = target_svc.department_code in ("WELLBEING", "ANTI_RAGGING") or q.risk_flag
    promise_dt, promise_label = compute_first_contact_promise(q.priority, is_clinical)
    q.first_contact_promise_at = promise_dt
    q.first_contact_promise_label = promise_label
    q.updated_at = datetime.utcnow()

    timeline_msg = f"Passed from {from_office} to {to_office}. You don't need to explain again."
    if (payload.reason or "").strip():
        timeline_msg = f"{timeline_msg} ({payload.reason.strip()})"

    db.add(
        QueryResponse(
            query_id=q.id,
            responder_id=current_user.id,
            message=timeline_msg,
            is_official=True,
            attachment_label=f"Transfer #{q.redirect_count}",
        )
    )

    # Neutral student notification + new handler alert
    db.add(
        Notification(
            user_id=q.student_id,
            title=f"Support Update on {q.ticket_code}",
            message=f"Passed from {from_office} to {to_office}. You don't need to explain again.",
            notif_type="query",
            link_path="/get-support",
        )
    )
    db.add(
        Notification(
            user_id=new_assignee.id,
            title=f"Transferred Handoff: {q.ticket_code}",
            message=f"Transferred from {from_office} with student summary intact.",
            notif_type="query",
            link_path="/staff-dashboard",
        )
    )

    db.commit()
    refreshed = (
        db.query(Query)
        .options(
            joinedload(Query.student).joinedload(User.student_profile),
            joinedload(Query.assigned_to).joinedload(User.role),
            joinedload(Query.category),
            joinedload(Query.routed_department),
            joinedload(Query.primary_service),
            joinedload(Query.secondary_service),
            joinedload(Query.responses).joinedload(QueryResponse.responder).joinedload(User.role),
            joinedload(Query.feedback),
        )
        .filter(Query.id == q.id)
        .first()
    )
    return _serialize_query(refreshed, current_user)
