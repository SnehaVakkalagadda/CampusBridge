from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query as FastQuery
from sqlalchemy.orm import Session, joinedload

from ..auth import get_current_user
from ..database import get_db
from ..models import Comment, CommunityPost, Notification, User, Vote
from ..schemas import CommentCreate, CommunityPostCreate, ReportPostRequest

router = APIRouter(prefix="/api/community", tags=["Ask Seniors Community"])


def _serialize_post(post: CommunityPost, viewer_id: int, votes_map: dict) -> dict:
    post_votes = votes_map.get(("post", post.id), set())
    author_name = post.author.anon_alias if post.is_anonymous else post.author.full_name
    author_badge = (
        "Anonymous Student"
        if post.is_anonymous
        else (
            post.author.student_profile.council_role or post.author.role.display_name
            if post.author.student_profile and post.author.student_profile.is_council_member
            else post.author.role.display_name
        )
    )

    comments_data = []
    for c in post.comments:
        c_votes = votes_map.get(("comment", c.id), set())
        c_author = c.author.anon_alias if c.is_anonymous else c.author.full_name
        c_role = (
            "Anonymous Peer"
            if c.is_anonymous
            else (c.author.designation or c.author.role.display_name)
        )
        comments_data.append(
            {
                "id": c.id,
                "body": c.body,
                "is_anonymous": c.is_anonymous,
                "is_verified_answer": c.is_verified_answer,
                "is_official_info": c.is_official_info,
                "author_name": c_author,
                "author_role": c_role,
                "upvotes": len(c_votes),
                "user_upvoted": viewer_id in c_votes,
                "created_at": c.created_at.isoformat(),
            }
        )
    comments_data.sort(key=lambda x: (not x["is_verified_answer"], -x["upvotes"]))

    return {
        "id": post.id,
        "title": post.title,
        "body": post.body,
        "category": post.category,
        "is_anonymous": post.is_anonymous,
        "author_name": author_name,
        "author_badge": author_badge,
        "tagged_mentor": {
            "id": post.tagged_mentor.id,
            "full_name": post.tagged_mentor.full_name,
            "designation": post.tagged_mentor.designation,
        }
        if post.tagged_mentor
        else None,
        "is_faq": post.is_faq,
        "is_reported": post.is_reported,
        "report_reason": post.report_reason,
        "verified_official_note": post.verified_official_note,
        "upvotes": len(post_votes),
        "user_upvoted": viewer_id in post_votes,
        "comments": comments_data,
        "created_at": post.created_at.isoformat(),
    }


def _load_votes_map(db: Session) -> dict:
    votes = db.query(Vote).all()
    votes_map = {}
    for v in votes:
        votes_map.setdefault((v.target_type, v.target_id), set()).add(v.user_id)
    return votes_map


@router.get("/posts")
def list_posts(
    category: Optional[str] = FastQuery(default=None),
    faq_only: bool = FastQuery(default=False),
    tagged_to_me: bool = FastQuery(default=False),
    q: Optional[str] = FastQuery(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(CommunityPost).options(
        joinedload(CommunityPost.author).joinedload(User.role),
        joinedload(CommunityPost.author).joinedload(User.student_profile),
        joinedload(CommunityPost.tagged_mentor),
        joinedload(CommunityPost.comments).joinedload(Comment.author).joinedload(User.role),
    )
    if category and category != "ALL":
        query = query.filter(CommunityPost.category == category)
    if faq_only:
        query = query.filter(CommunityPost.is_faq == True)
    if tagged_to_me:
        query = query.filter(CommunityPost.tagged_mentor_id == current_user.id)

    posts = query.order_by(CommunityPost.created_at.desc()).all()
    if q:
        needle = q.lower().strip()
        posts = [p for p in posts if needle in f"{p.title} {p.body} {p.category}".lower()]

    votes_map = _load_votes_map(db)
    return [_serialize_post(p, current_user.id, votes_map) for p in posts]


@router.post("/posts")
def create_post(
    payload: CommunityPostCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    post = CommunityPost(
        author_id=current_user.id,
        title=payload.title.strip(),
        body=payload.body.strip(),
        category=payload.category,
        is_anonymous=payload.is_anonymous,
        tagged_mentor_id=payload.tagged_mentor_id,
    )
    db.add(post)
    db.flush()

    if payload.tagged_mentor_id:
        db.add(
            Notification(
                user_id=payload.tagged_mentor_id,
                title="You were tagged in Ask Seniors",
                message=f"Question: {payload.title.strip()}",
                notif_type="community",
                link_path="/community",
            )
        )
    db.commit()

    post = (
        db.query(CommunityPost)
        .options(
            joinedload(CommunityPost.author).joinedload(User.role),
            joinedload(CommunityPost.author).joinedload(User.student_profile),
            joinedload(CommunityPost.tagged_mentor),
            joinedload(CommunityPost.comments).joinedload(Comment.author).joinedload(User.role),
        )
        .filter(CommunityPost.id == post.id)
        .first()
    )
    return _serialize_post(post, current_user.id, _load_votes_map(db))


@router.post("/posts/{post_id}/comments")
def add_comment(
    post_id: int,
    payload: CommentCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    post = db.query(CommunityPost).filter(CommunityPost.id == post_id).first()
    if not post:
        raise HTTPException(status_code=404, detail="Post not found.")

    role_name = current_user.role.name
    is_verified = role_name in ("mentor", "staff", "admin") and not payload.is_anonymous
    is_official = payload.is_official_info and role_name in ("staff", "admin")

    comment = Comment(
        post_id=post.id,
        author_id=current_user.id,
        body=payload.body.strip(),
        is_anonymous=payload.is_anonymous,
        is_verified_answer=is_verified,
        is_official_info=is_official,
    )
    db.add(comment)
    if post.author_id != current_user.id:
        db.add(
            Notification(
                user_id=post.author_id,
                title="New Answer in Ask Seniors",
                message=f"Someone replied to '{post.title}': {payload.body.strip()[:100]}",
                notif_type="community",
                link_path="/community",
            )
        )
    db.commit()
    return {"ok": True, "comment_id": comment.id}


@router.post("/vote/{target_type}/{target_id}")
def toggle_vote(
    target_type: str,
    target_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if target_type not in ("post", "comment"):
        raise HTTPException(status_code=400, detail="Invalid vote target.")
    existing = (
        db.query(Vote)
        .filter(
            Vote.user_id == current_user.id,
            Vote.target_type == target_type,
            Vote.target_id == target_id,
        )
        .first()
    )
    if existing:
        db.delete(existing)
        voted = False
    else:
        db.add(Vote(user_id=current_user.id, target_type=target_type, target_id=target_id))
        voted = True
    db.commit()
    count = db.query(Vote).filter(Vote.target_type == target_type, Vote.target_id == target_id).count()
    return {"voted": voted, "upvotes": count}


@router.post("/posts/{post_id}/promote-faq")
def promote_to_faq(
    post_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role.name not in ("mentor", "staff", "admin"):
        raise HTTPException(status_code=403, detail="Only seniors/mentors or staff can promote answers to FAQ.")
    post = db.query(CommunityPost).filter(CommunityPost.id == post_id).first()
    if not post:
        raise HTTPException(status_code=404, detail="Post not found.")
    post.is_faq = not post.is_faq
    db.commit()
    return {"id": post.id, "is_faq": post.is_faq}


@router.post("/posts/{post_id}/report")
def report_post(
    post_id: int,
    payload: ReportPostRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    post = db.query(CommunityPost).filter(CommunityPost.id == post_id).first()
    if not post:
        raise HTTPException(status_code=404, detail="Post not found.")
    post.is_reported = True
    post.report_reason = payload.reason.strip()
    db.commit()
    return {"ok": True, "is_reported": True}


@router.get("/mentors")
def list_mentors_and_council(db: Session = Depends(get_db)):
    users = (
        db.query(User)
        .options(joinedload(User.role), joinedload(User.student_profile))
        .all()
    )
    directory = []
    for u in users:
        prof = u.student_profile
        if u.role.name == "mentor" or (prof and prof.is_council_member):
            directory.append(
                {
                    "id": u.id,
                    "full_name": u.full_name,
                    "designation": u.designation,
                    "email": u.email,
                    "avatar_color": u.avatar_color,
                    "branch": prof.branch if prof else "Campus-wide",
                    "year": prof.year if prof else 4,
                    "council_role": prof.council_role if prof else u.designation,
                    "mentor_bio": prof.mentor_bio if prof else "",
                    "helpful_points": prof.helpful_points if prof else 0,
                }
            )
    return directory
