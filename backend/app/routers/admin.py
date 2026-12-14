import re
from collections import Counter
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload

from ..auth import get_current_user
from ..database import get_db
from ..models import (
    AcademicResource,
    Appointment,
    CommunityPost,
    Feedback,
    MaterialRequest,
    Query,
    User,
)
from .queries import evaluate_auto_escalations

router = APIRouter(prefix="/api/admin", tags=["Admin & Analytics"])


@router.get("/analytics")
def get_analytics(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role.name != "admin":
        raise HTTPException(status_code=403, detail="Admin Analytics & Insights are restricted to Dean / Administrator only.")

    evaluate_auto_escalations(db)
    queries = (
        db.query(Query)
        .options(
            joinedload(Query.category),
            joinedload(Query.routed_department),
            joinedload(Query.primary_service),
            joinedload(Query.responses),
        )
        .all()
    )
    feedbacks = db.query(Feedback).all()
    appointments = db.query(Appointment).all()
    mat_reqs = db.query(MaterialRequest).all()
    posts = db.query(CommunityPost).all()
    resources_count = db.query(AcademicResource).count()

    cat_counts = Counter(q.category.name if q.category else "Other" for q in queries)
    status_counts = Counter(q.status for q in queries)
    priority_counts = Counter(q.priority for q in queries)
    resolution_counts = Counter(f.resolution_status for f in feedbacks)

    avg_rating = round(sum(f.rating for f in feedbacks) / len(feedbacks), 2) if feedbacks else 0.0
    anon_count = sum(1 for q in queries if q.is_anonymous)

    # Privacy-safe aggregated counselling capacity metrics (no personal clinical details exposed)
    counselling_appts = [a for a in appointments if a.service_type == "counselling"]
    online_c = [a for a in counselling_appts if a.mode == "online"]
    inperson_c = [a for a in counselling_appts if a.mode == "in_person"]

    wellbeing_capacity = [
        {
            "service": "Online Counselling",
            "available": sum(1 for a in online_c if a.status == "available"),
            "booked_or_done": sum(1 for a in online_c if a.status in ("requested", "confirmed", "completed")),
        },
        {
            "service": "In-Person Counselling",
            "available": sum(1 for a in inperson_c if a.status == "available"),
            "booked_or_done": sum(1 for a in inperson_c if a.status in ("requested", "confirmed", "completed")),
        },
    ]

    escalated_list = [
        {
            "id": q.id,
            "ticket_code": q.ticket_code,
            "title": q.title,
            "department": q.routed_department.name if q.routed_department else "General",
            "priority": q.priority,
            "status": q.status,
            "escalation_reason": q.escalation_reason,
            "hours_open": round((datetime.utcnow() - q.created_at).total_seconds() / 3600.0, 1),
        }
        for q in queries
        if q.is_escalated and q.status != "resolved" and (not q.category or q.category.slug not in ("mental_health", "medical"))
    ]

    # Dean Panel: "Where students get stuck" (last 30 days, suppress any count under 5)
    now = datetime.utcnow()
    cutoff_30d = now - timedelta(days=30)
    queries_30d = [q for q in queries if q.created_at >= cutoff_30d]
    total_q = len(queries_30d)
    avg_redirect = round(sum((q.redirect_count or 0) for q in queries_30d) / total_q, 1) if total_q else 0.0
    multi_transfer_raw = sum(1 for q in queries_30d if (q.redirect_count or 0) > 1)
    multi_transfer_suppressed = multi_transfer_raw < 5
    multi_transfer_share_pct = round((multi_transfer_raw / total_q) * 100) if (total_q and not multi_transfer_suppressed) else None

    missed_by_office: Counter = Counter()
    loop_pairs: Counter = Counter()
    loop_cases_seen: dict = {}

    for q in queries_30d:
        for r in (q.responses or []):
            if (r.attachment_label or "").startswith("Transfer #"):
                m = re.match(r"Passed from (.+?) to (.+?)\.", r.message or "")
                if m:
                    pair = (m.group(1).strip(), m.group(2).strip())
                    loop_cases_seen.setdefault(pair, set()).add(q.id)

        if q.category and q.category.slug == "mental_health":
            continue
        office_name = (
            q.primary_service.name
            if q.primary_service
            else (q.routed_department.name if q.routed_department else "General Administration & Registrar")
        )
        official_replies = [
            r for r in (q.responses or [])
            if r.is_official and (r.attachment_label or "") != "3-Day Check-In" and not (r.attachment_label or "").startswith("Transfer #")
        ]
        missed = False
        if q.is_escalated:
            missed = True
        elif q.first_contact_promise_at:
            if official_replies:
                first_reply = min(official_replies, key=lambda r: r.created_at)
                if first_reply.created_at > q.first_contact_promise_at:
                    missed = True
            elif now > q.first_contact_promise_at and q.status != "resolved":
                missed = True
        if missed:
            missed_by_office[office_name] += 1

    for pair, qids in loop_cases_seen.items():
        loop_pairs[pair] = len(qids)

    most_common_loop = None
    if loop_pairs:
        top_pair, top_loop_count = loop_pairs.most_common(1)[0]
        loop_suppressed = top_loop_count < 5
        most_common_loop = {
            "from_office": top_pair[0],
            "to_office": top_pair[1],
            "count": None if loop_suppressed else top_loop_count,
            "suppressed": loop_suppressed,
            "display": "< 5 cases (suppressed)" if loop_suppressed else f"{top_pair[0]} -> {top_pair[1]} ({top_loop_count} cases)",
        }

    top_missed_offices = []
    for office_name, raw_cnt in missed_by_office.most_common(3):
        is_supp = raw_cnt < 5
        top_missed_offices.append({
            "office_name": office_name,
            "missed_count": None if is_supp else raw_cnt,
            "suppressed": is_supp,
            "display_count": "< 5 (suppressed)" if is_supp else str(raw_cnt),
        })

    return {
        "summary": {
            "total_queries": len(queries),
            "resolved_queries": status_counts.get("resolved", 0),
            "escalated_queries": sum(1 for q in queries if q.is_escalated and q.status != "resolved"),
            "anonymous_queries": anon_count,
            "anonymous_rate": round((anon_count / len(queries)) * 100) if queries else 0,
            "avg_feedback_rating": avg_rating,
            "total_feedback": len(feedbacks),
            "open_material_requests": sum(1 for m in mat_reqs if m.status != "fulfilled"),
            "total_resources": resources_count,
            "faq_count": sum(1 for p in posts if p.is_faq),
            "reported_posts": sum(1 for p in posts if p.is_reported),
        },
        "stuck_metrics": {
            "label": "Last 30 days (demo data)",
            "window_days": 30,
            "total_suppressed": total_q < 5,
            "avg_redirect_count": None if total_q < 5 else avg_redirect,
            "multi_transfer_count": None if multi_transfer_suppressed else multi_transfer_raw,
            "multi_transfer_suppressed": multi_transfer_suppressed,
            "multi_transfer_share_pct": multi_transfer_share_pct,
            "top_missed_offices": top_missed_offices,
            "most_common_handoff_loop": most_common_loop,
        },
        "escalated_tickets": escalated_list,
        "queries_by_category": [{"name": k, "count": v} for k, v in cat_counts.items()],
        "queries_by_status": [
            {"status": s.replace("_", " ").title(), "count": status_counts.get(s, 0)}
            for s in ("received", "assigned", "in_progress", "resolved")
        ],
        "queries_by_priority": [
            {"priority": p, "count": priority_counts.get(p, 0)}
            for p in ("Normal", "High", "Urgent")
        ],
        "feedback_breakdown": [
            {"name": "Resolved", "value": resolution_counts.get("resolved", 0)},
            {"name": "Partially Resolved", "value": resolution_counts.get("partially_resolved", 0)},
            {"name": "Unresolved", "value": resolution_counts.get("unresolved", 0)},
        ],
        "wellbeing_capacity": wellbeing_capacity,
    }
