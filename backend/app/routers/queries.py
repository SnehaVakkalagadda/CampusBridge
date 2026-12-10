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
    User,
)
from ..schemas import (
    QueryCreateRequest,
    QueryResponseCreateRequest,
    QueryStatusUpdateRequest,
)
from ..triage import build_concise_summary, detect_category_and_priority, search_knowledge_docs

router = APIRouter(prefix="/api/queries", tags=["Queries & Smart Routing"])

SLA_HOURS_BY_PRIORITY = {"Urgent": 4, "High": 24, "Normal": 48}


def evaluate_auto_escalations(db: Session) -> list:
    """Escalate unresponded tickets whose age exceeds their SLA threshold."""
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
        # Only escalate if no official staff response has been posted yet
        has_official_reply = any(r.is_official for r in q.responses)
        if has_official_reply:
            continue

        sla_hrs = q.sla_hours or SLA_HOURS_BY_PRIORITY.get(q.priority, 48)
        elapsed_hrs = (now - q.created_at).total_seconds() / 3600.0
        if elapsed_hrs < sla_hrs:
            continue

        prev_priority = q.priority
        if q.priority == "Normal":
            q.priority = "High"
        elif q.priority == "High":
            q.priority = "Urgent"

        cat_slug = q.category.slug if q.category else ""
        is_clinical = cat_slug in ("mental_health", "medical")
        q.is_escalated = True
        q.escalated_at = now
        q.escalation_reason = (
            f"Auto-escalated after {int(elapsed_hrs)}h without response "
            f"(exceeded {sla_hrs}h {prev_priority} SLA; upgraded to {q.priority})."
        )
        if not is_clinical and admin_user:
            q.escalated_to_id = admin_user.id

        # Notify student
        db.add(
            Notification(
                user_id=q.student_id,
                title=f"Priority Escalated: {q.ticket_code}",
                message=f"Your query '{q.title}' exceeded the {sla_hrs}h response window and was auto-escalated to {q.priority} priority.",
                notif_type="query",
                link_path="/ask-privately",
            )
        )
        # Notify assigned staff
        if q.assigned_to_id:
            db.add(
                Notification(
                    user_id=q.assigned_to_id,
                    title=f"SLA Breach Alert: {q.ticket_code}",
                    message=q.escalation_reason,
                    notif_type="query",
                    link_path="/staff-dashboard",
                )
            )
        # Notify Admin only for non-clinical tickets (preserve clinical privacy)
        if not is_clinical and admin_user and admin_user.id != q.assigned_to_id:
            db.add(
                Notification(
                    user_id=admin_user.id,
                    title=f"Auto-Escalated Ignored Ticket: {q.ticket_code}",
                    message=f"{q.routed_department.name if q.routed_department else 'Department'}: {q.title} ({q.escalation_reason})",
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
        if cat_slug in ("mental_health", "medical"):
            return False  # Strictly private to authorised wellbeing/medical professionals
        if user.department_id and q.routed_department_id:
            # General staff see their department queries; Accounts sees fees/scholarships
            if user.department.code == "ACCOUNTS":
                return cat_slug in ("fees", "scholarships")
            return q.routed_department_id == user.department_id or q.assigned_to_id == user.id
        return not is_sensitive
    if role == "admin":
        # Admin oversees service health, but mental health/medical details remain restricted to counsellors
        return cat_slug not in ("mental_health", "medical")
    if role == "mentor":
        return q.triage_level == 2 and not is_sensitive
    return False


def _serialize_query(q: Query, viewer: User) -> dict:
    is_owner = q.student_id == viewer.id
    hide_identity = q.is_anonymous and not q.identity_revealed and not is_owner
    student_display = q.student.anon_alias if hide_identity else q.student.full_name
    student_meta = (
        "Verified Campus Member (Identity Protected)"
        if hide_identity
        else (
            f"{q.student.student_profile.branch} · Year {q.student.student_profile.year}"
            if q.student.student_profile
            else q.student.designation
        )
    )

    return {
        "id": q.id,
        "ticket_code": q.ticket_code,
        "title": q.title,
        "description": q.description,
        "ai_summary": q.ai_summary,
        "triage_level": q.triage_level,
        "priority": q.priority,
        "status": q.status,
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
        "assigned_to": {
            "id": q.assigned_to.id,
            "full_name": q.assigned_to.full_name,
            "designation": q.assigned_to.designation,
        }
        if q.assigned_to
        else None,
        "branch_context": q.branch_context,
        "year_context": q.year_context,
        "subject_context": q.subject_context,
        "official_source_ref": q.official_source_ref,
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
                    q.student.anon_alias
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


@router.post("")
def create_query(
    payload: QueryCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    combined_text = f"{payload.title}. {payload.description} {payload.subject_context or ''}"
    detected_slug, detected_priority, triage_level = detect_category_and_priority(
        combined_text, payload.category_slug
    )

    category = db.query(QueryCategory).filter(QueryCategory.slug == detected_slug).first()
    if not category:
        category = db.query(QueryCategory).first()

    priority = payload.priority if payload.priority in ("Normal", "High", "Urgent") else detected_priority
    # Safety override: urgent mental/medical keywords stay Urgent
    if detected_priority == "Urgent":
        priority = "Urgent"

    dept = category.default_department if category else db.query(Department).first()

    # Auto-assign appropriate handler from routed department
    assignee = None
    if dept:
        assignee = (
            db.query(User)
            .filter(User.department_id == dept.id, User.id != current_user.id)
            .first()
        )

    profile = current_user.student_profile
    branch_ctx = payload.branch_context or (profile.branch if profile else "")
    year_ctx = payload.year_context or (profile.year if profile else None)

    docs = search_knowledge_docs(db, combined_text, detected_slug)
    official_ref = f"{docs[0].source_code} — {docs[0].title}" if docs else ""

    summary = build_concise_summary(
        f"{payload.title}: {payload.description}",
        category.name if category else "General",
        branch_ctx,
        year_ctx,
        payload.subject_context or "",
    )

    count = db.query(Query).count() + 101
    ticket_code = f"CB-{2026}-{count}"

    new_query = Query(
        ticket_code=ticket_code,
        student_id=current_user.id,
        category_id=category.id,
        routed_department_id=dept.id if dept else None,
        assigned_to_id=assignee.id if assignee else None,
        title=payload.title.strip(),
        description=payload.description.strip(),
        ai_summary=summary,
        triage_level=triage_level,
        priority=priority,
        status="assigned" if assignee else "received",
        is_anonymous=payload.is_anonymous,
        branch_context=branch_ctx,
        year_context=year_ctx,
        subject_context=payload.subject_context or "",
        official_source_ref=official_ref,
        sla_hours=SLA_HOURS_BY_PRIORITY.get(priority, 48),
    )
    db.add(new_query)
    db.flush()

    # Create notifications for student and assigned staff
    db.add(
        Notification(
            user_id=current_user.id,
            title=f"Query {ticket_code} Routed",
            message=f"Your query was categorized as {category.name} ({priority} priority) and routed to {dept.name if dept else 'Support Desk'}.",
            notif_type="query",
            link_path="/ask-privately",
        )
    )
    if assignee:
        db.add(
            Notification(
                user_id=assignee.id,
                title=f"New {priority} Query: {ticket_code}",
                message=summary,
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
    """Demo helper: ages an open ticket past its SLA and runs auto-escalation immediately."""
    if current_user.role.name not in ("admin", "staff", "counsellor"):
        raise HTTPException(status_code=403, detail="Staff or Admin role required.")
    q = db.query(Query).filter(Query.id == query_id).first()
    if not q:
        raise HTTPException(status_code=404, detail="Query not found.")
    sla_hrs = q.sla_hours or SLA_HOURS_BY_PRIORITY.get(q.priority, 48)
    q.created_at = datetime.utcnow() - timedelta(hours=sla_hrs + 3)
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

    q.status = payload.status
    if payload.priority in ("Normal", "High", "Urgent"):
        q.priority = payload.priority
    if payload.assigned_to_id:
        q.assigned_to_id = payload.assigned_to_id
    elif not q.assigned_to_id:
        q.assigned_to_id = current_user.id
    q.updated_at = datetime.utcnow()

    db.add(
        Notification(
            user_id=q.student_id,
            title=f"{q.ticket_code} Updated to {payload.status.replace('_', ' ').title()}",
            message=f"Your query '{q.title}' is now {payload.status.replace('_', ' ')}.",
            notif_type="query",
            link_path="/ask-privately",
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

    resp = QueryResponse(
        query_id=q.id,
        responder_id=current_user.id,
        message=payload.message.strip(),
        is_official=not is_owner,
        attachment_label=payload.attachment_label or "",
    )
    db.add(resp)
    q.updated_at = datetime.utcnow()

    if not is_owner and q.status in ("received", "assigned"):
        q.status = "in_progress"
        if not q.assigned_to_id:
            q.assigned_to_id = current_user.id

    target_user_id = q.student_id if not is_owner else (q.assigned_to_id or q.student_id)
    if target_user_id != current_user.id:
        db.add(
            Notification(
                user_id=target_user_id,
                title=f"New Reply on {q.ticket_code}",
                message=payload.message.strip()[:140],
                notif_type="query",
                link_path="/ask-privately" if target_user_id == q.student_id else "/staff-dashboard",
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
            joinedload(Query.responses).joinedload(QueryResponse.responder).joinedload(User.role),
            joinedload(Query.feedback),
        )
        .filter(Query.id == query_id)
        .first()
    )
    return _serialize_query(updated, current_user)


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
                title=f"Identity Revealed on {q.ticket_code}",
                message=f"{current_user.full_name} chose to share their identity for follow-up on {q.ticket_code}.",
                notif_type="query",
                link_path="/staff-dashboard",
            )
        )
    db.commit()
    return {"ok": True, "identity_revealed": True}
