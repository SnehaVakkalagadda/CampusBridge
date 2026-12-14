from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload

from ..auth import (
    create_access_token,
    get_current_user,
    hash_password,
    serialize_user,
    verify_password,
)
from ..database import get_db
from ..models import Role, StudentProfile, User
from ..schemas import DemoSwitchRequest, LoginRequest, RegisterRequest

router = APIRouter(prefix="/api/auth", tags=["Authentication"])

DEMO_ROLE_EMAILS = {
    "student": "ananya.cse@campusbridge.edu",
    "priya": "priya.cse@campusbridge.edu",
    "arjun": "arjun.cse@campusbridge.edu",
    "mentor": "vikram.mentor@campusbridge.edu",
    "staff": "prof.sharma@campusbridge.edu",
    "accounts": "accounts.officer@campusbridge.edu",
    "counsellor": "dr.meera@campusbridge.edu",
    "counsellor_peer": "arjun.counsellor@campusbridge.edu",
    "icc": "icc.officer@campusbridge.edu",
    "navigator": "navigator@campusbridge.edu",
    "admin": "dean.admin@campusbridge.edu",
}


@router.post("/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = (
        db.query(User)
        .options(joinedload(User.role), joinedload(User.department), joinedload(User.student_profile))
        .filter(User.email == payload.email.strip().lower())
        .first()
    )
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    token = create_access_token(user)
    return {"access_token": token, "token_type": "bearer", "user": serialize_user(user)}


@router.post("/demo-login")
def demo_login(payload: DemoSwitchRequest, db: Session = Depends(get_db)):
    email = DEMO_ROLE_EMAILS.get(payload.role.lower())
    if not email:
        raise HTTPException(status_code=400, detail="Unknown demo role.")
    user = (
        db.query(User)
        .options(joinedload(User.role), joinedload(User.department), joinedload(User.student_profile))
        .filter(User.email == email)
        .first()
    )
    if not user:
        raise HTTPException(status_code=404, detail="Demo account not seeded yet.")
    token = create_access_token(user)
    return {"access_token": token, "token_type": "bearer", "user": serialize_user(user)}


@router.post("/register")
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=400, detail="An account with this email already exists.")
    student_role = db.query(Role).filter(Role.name == "student").first()
    if not student_role:
        raise HTTPException(status_code=500, detail="Student role not configured.")

    count = db.query(User).count() + 1001
    user = User(
        email=email,
        password_hash=hash_password(payload.password),
        full_name=payload.full_name.strip(),
        anon_alias=f"Campus Member #CB-{count}",
        role_id=student_role.id,
        designation="Student",
        avatar_color="#0D9488",
    )
    db.add(user)
    db.flush()

    profile = StudentProfile(
        user_id=user.id,
        roll_number=f"26{payload.branch[:3].upper()}{count}",
        branch=payload.branch.upper(),
        year=payload.year,
        semester=payload.semester,
        hostel_resident=payload.hostel_resident,
    )
    db.add(profile)
    db.commit()

    user = (
        db.query(User)
        .options(joinedload(User.role), joinedload(User.department), joinedload(User.student_profile))
        .filter(User.id == user.id)
        .first()
    )
    token = create_access_token(user)
    return {"access_token": token, "token_type": "bearer", "user": serialize_user(user)}


@router.get("/me")
def me(current_user: User = Depends(get_current_user)):
    return serialize_user(current_user)


@router.get("/demo-accounts")
def list_demo_accounts(db: Session = Depends(get_db)):
    users = (
        db.query(User)
        .options(joinedload(User.role), joinedload(User.department))
        .order_by(User.id)
        .all()
    )
    return [
        {
            "email": u.email,
            "full_name": u.full_name,
            "role": u.role.name,
            "role_display": u.role.display_name,
            "designation": u.designation,
            "department": u.department.name if u.department else "Campus-wide",
            "demo_password": "password123",
        }
        for u in users
    ]
