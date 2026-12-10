from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload

from ..auth import get_current_user
from ..database import get_db
from ..models import AnonymousExperience, Feedback, Query, User
from ..schemas import ExperienceModerationRequest, FeedbackCreateRequest

router = APIRouter(prefix="/api/feedback", tags=["Feedback & Anonymous Experiences"])


@router.post("/queries/{query_id}")
def submit_query_feedback(
    query_id: int,
    payload: FeedbackCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(Query).options(joinedload(Query.category)).filter(Query.id == query_id).first()
    if not q or q.student_id != current_user.id:
        raise HTTPException(status_code=403, detail="You can only submit feedback on your own queries.")
    if payload.resolution_status not in ("resolved", "partially_resolved", "unresolved"):
        raise HTTPException(status_code=400, detail="Invalid resolution status.")

    existing = db.query(Feedback).filter(Feedback.query_id == query_id).first()
    if existing:
        existing.resolution_status = payload.resolution_status
        existing.rating = payload.rating
        existing.comment = payload.comment.strip()
        fb = existing
    else:
        fb = Feedback(
            query_id=query_id,
            student_id=current_user.id,
            resolution_status=payload.resolution_status,
            rating=payload.rating,
            comment=payload.comment.strip(),
        )
        db.add(fb)

    if payload.resolution_status == "resolved":
        q.status = "resolved"

    exp_created = False
    if payload.share_anonymous_experience and payload.consent_given and payload.experience_story and len(payload.experience_story.strip()) >= 10:
        db.add(
            AnonymousExperience(
                student_id=current_user.id,
                category_label=payload.experience_category or (q.category.name if q.category else "Student Support"),
                story=payload.experience_story.strip(),
                helpful_tag="Verified Student Experience",
                consent_given=True,
                is_approved=True,  # Immediately visible in prototype demo, with admin toggle to moderate/hide
            )
        )
        exp_created = True

    db.commit()
    return {
        "ok": True,
        "resolution_status": fb.resolution_status,
        "rating": fb.rating,
        "experience_shared": exp_created,
    }


@router.get("/experiences")
def list_public_experiences(db: Session = Depends(get_db)):
    exps = (
        db.query(AnonymousExperience)
        .filter(AnonymousExperience.is_approved == True, AnonymousExperience.consent_given == True)
        .order_by(AnonymousExperience.created_at.desc())
        .all()
    )
    return [
        {
            "id": e.id,
            "category_label": e.category_label,
            "story": e.story,
            "helpful_tag": e.helpful_tag,
            "created_at": e.created_at.isoformat(),
        }
        for e in exps
    ]


@router.get("/experiences/all")
def list_all_experiences_for_moderation(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role.name not in ("admin", "counsellor"):
        raise HTTPException(status_code=403, detail="Moderation access restricted to Admin or Counsellor.")
    exps = db.query(AnonymousExperience).order_by(AnonymousExperience.created_at.desc()).all()
    return [
        {
            "id": e.id,
            "category_label": e.category_label,
            "story": e.story,
            "helpful_tag": e.helpful_tag,
            "is_approved": e.is_approved,
            "consent_given": e.consent_given,
            "created_at": e.created_at.isoformat(),
        }
        for e in exps
    ]


@router.patch("/experiences/{exp_id}")
def moderate_experience(
    exp_id: int,
    payload: ExperienceModerationRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role.name not in ("admin", "counsellor"):
        raise HTTPException(status_code=403, detail="Moderation access restricted.")
    exp = db.query(AnonymousExperience).filter(AnonymousExperience.id == exp_id).first()
    if not exp:
        raise HTTPException(status_code=404, detail="Experience not found.")
    exp.is_approved = payload.is_approved
    db.commit()
    return {"id": exp.id, "is_approved": exp.is_approved}
