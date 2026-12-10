from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..auth import get_current_user
from ..database import get_db
from ..models import KnowledgeDoc, Notification, Role, User

router = APIRouter(prefix="/api/accounts", tags=["Accounts, Fees & Circulars"])


class CircularCreateRequest(BaseModel):
    title: str = Field(min_length=4, max_length=200)
    category_slug: str = "fees"  # fees, scholarships, administration
    source_code: str = Field(min_length=2, max_length=100)
    keywords: str = Field(min_length=3)
    summary: str = Field(min_length=10)
    official_url_label: str = "Official Accounts & Scholarship Circular"
    notify_students: bool = False


class CircularUpdateRequest(BaseModel):
    title: Optional[str] = None
    category_slug: Optional[str] = None
    source_code: Optional[str] = None
    keywords: Optional[str] = None
    summary: Optional[str] = None
    official_url_label: Optional[str] = None


class BroadcastNotificationRequest(BaseModel):
    title: str = Field(min_length=4, max_length=180)
    message: str = Field(min_length=8)
    alert_kind: str = "scholarship"  # scholarship, fee_deadline, reimbursement, concession
    link_path: str = "/assistant"


def _require_accounts_or_admin(user: User):
    is_accounts = user.role.name == "staff" and user.department and user.department.code == "ACCOUNTS"
    if not (is_accounts or user.role.name == "admin"):
        raise HTTPException(
            status_code=403,
            detail="Restricted to Accounts & Fees Officer or Administrator.",
        )


def _broadcast_to_students(db: Session, title: str, message: str, notif_type: str, link_path: str) -> int:
    recipients = (
        db.query(User)
        .join(Role, User.role_id == Role.id)
        .filter(Role.name.in_(["student", "mentor"]))
        .all()
    )
    for u in recipients:
        db.add(
            Notification(
                user_id=u.id,
                title=title,
                message=message,
                notif_type=notif_type,
                link_path=link_path,
            )
        )
    return len(recipients)


@router.get("/circulars")
def list_fee_circulars(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    docs = (
        db.query(KnowledgeDoc)
        .filter(KnowledgeDoc.category_slug.in_(["fees", "scholarships"]))
        .order_by(KnowledgeDoc.id.desc())
        .all()
    )
    return [
        {
            "id": d.id,
            "title": d.title,
            "category_slug": d.category_slug,
            "source_code": d.source_code,
            "keywords": d.keywords,
            "summary": d.summary,
            "official_url_label": d.official_url_label,
            "last_verified": d.last_verified,
        }
        for d in docs
    ]


@router.post("/circulars")
def create_circular(
    payload: CircularCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_accounts_or_admin(current_user)
    today = datetime.utcnow().strftime("%Y-%m-%d")
    doc = KnowledgeDoc(
        title=payload.title.strip(),
        category_slug=payload.category_slug,
        source_code=payload.source_code.strip(),
        keywords=payload.keywords.strip(),
        summary=payload.summary.strip(),
        official_url_label=payload.official_url_label.strip(),
        last_verified=today,
    )
    db.add(doc)
    db.flush()

    notified_count = 0
    if payload.notify_students:
        notified_count = _broadcast_to_students(
            db,
            title=f"New Circular ({doc.source_code}): {doc.title}",
            message=doc.summary[:180],
            notif_type="info",
            link_path="/assistant",
        )

    db.commit()
    db.refresh(doc)
    return {
        "circular": {
            "id": doc.id,
            "title": doc.title,
            "category_slug": doc.category_slug,
            "source_code": doc.source_code,
            "keywords": doc.keywords,
            "summary": doc.summary,
            "official_url_label": doc.official_url_label,
            "last_verified": doc.last_verified,
        },
        "notified_count": notified_count,
    }


@router.patch("/circulars/{doc_id}")
def update_circular(
    doc_id: int,
    payload: CircularUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_accounts_or_admin(current_user)
    doc = db.query(KnowledgeDoc).filter(KnowledgeDoc.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Circular not found.")

    if payload.title is not None:
        doc.title = payload.title.strip()
    if payload.category_slug is not None:
        doc.category_slug = payload.category_slug
    if payload.source_code is not None:
        doc.source_code = payload.source_code.strip()
    if payload.keywords is not None:
        doc.keywords = payload.keywords.strip()
    if payload.summary is not None:
        doc.summary = payload.summary.strip()
    if payload.official_url_label is not None:
        doc.official_url_label = payload.official_url_label.strip()
    doc.last_verified = datetime.utcnow().strftime("%Y-%m-%d")

    db.commit()
    db.refresh(doc)
    return {
        "id": doc.id,
        "title": doc.title,
        "category_slug": doc.category_slug,
        "source_code": doc.source_code,
        "keywords": doc.keywords,
        "summary": doc.summary,
        "official_url_label": doc.official_url_label,
        "last_verified": doc.last_verified,
    }


@router.delete("/circulars/{doc_id}")
def delete_circular(
    doc_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_accounts_or_admin(current_user)
    doc = db.query(KnowledgeDoc).filter(KnowledgeDoc.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Circular not found.")
    db.delete(doc)
    db.commit()
    return {"ok": True}


@router.post("/notify-students")
def send_fee_or_scholarship_alert(
    payload: BroadcastNotificationRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_accounts_or_admin(current_user)
    count = _broadcast_to_students(
        db,
        title=payload.title.strip(),
        message=payload.message.strip(),
        notif_type=f"accounts_{payload.alert_kind}",
        link_path=payload.link_path or "/assistant",
    )
    db.commit()
    return {"ok": True, "recipients_count": count}


@router.get("/broadcasts")
def list_recent_broadcasts(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_accounts_or_admin(current_user)
    items = (
        db.query(Notification)
        .filter(Notification.notif_type.like("accounts_%"))
        .order_by(Notification.created_at.desc())
        .limit(40)
        .all()
    )
    seen = set()
    unique = []
    for n in items:
        key = (n.title, n.message)
        if key not in seen:
            seen.add(key)
            unique.append(
                {
                    "id": n.id,
                    "title": n.title,
                    "message": n.message,
                    "notif_type": n.notif_type,
                    "created_at": n.created_at.isoformat(),
                }
            )
    return unique[:10]
