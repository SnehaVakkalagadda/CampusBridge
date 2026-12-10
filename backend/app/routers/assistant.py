from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..auth import get_current_user
from ..database import get_db
from ..models import KnowledgeDoc, User
from ..schemas import AssistantChatRequest
from ..triage import analyze_and_triage

router = APIRouter(prefix="/api/assistant", tags=["AI Conversational Assistant"])


@router.post("/chat")
def chat_with_assistant(
    payload: AssistantChatRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = current_user.student_profile
    branch = payload.branch or (profile.branch if profile else "CSE")
    year = payload.year or (profile.year if profile else 1)
    return analyze_and_triage(db, payload.message, branch=branch, year=year)


@router.get("/knowledge")
def list_knowledge_docs(db: Session = Depends(get_db)):
    docs = db.query(KnowledgeDoc).order_by(KnowledgeDoc.id).all()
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
