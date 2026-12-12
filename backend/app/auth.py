import hashlib
import hmac
import logging
import os
import secrets
import warnings
from datetime import datetime, timedelta
from typing import Optional

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session, joinedload

from .database import get_db
from .models import User

logger = logging.getLogger("campusbridge.auth")
_DEFAULT_DEMO_SECRET = "campusbridge-hackathon-demo-secret-key-2026"
SECRET_KEY = os.environ.get("CAMPUSBRIDGE_SECRET") or _DEFAULT_DEMO_SECRET
if SECRET_KEY == _DEFAULT_DEMO_SECRET:
    msg = (
        "SECURITY WARNING: CAMPUSBRIDGE_SECRET environment variable is not set. "
        "Using built-in demo fallback secret — DO NOT use this in production!"
    )
    warnings.warn(msg, RuntimeWarning, stacklevel=2)
    logger.warning(msg)
ALGORITHM = "HS256"
TOKEN_EXPIRE_HOURS = 48

security = HTTPBearer(auto_error=False)


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 100_000).hex()
    return f"{salt}${digest}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        salt, expected_digest = stored_hash.split("$", 1)
    except ValueError:
        return False
    actual = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 100_000).hex()
    return hmac.compare_digest(actual, expected_digest)


def create_access_token(user: User) -> str:
    payload = {
        "sub": str(user.id),
        "email": user.email,
        "role": user.role.name,
        "exp": datetime.utcnow() + timedelta(hours=TOKEN_EXPIRE_HOURS),
    }
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security),
    db: Session = Depends(get_db),
) -> User:
    if not credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Please sign in with a CampusBridge account.",
        )
    try:
        payload = jwt.decode(credentials.credentials, SECRET_KEY, algorithms=[ALGORITHM])
        user_id = int(payload.get("sub"))
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired session token. Please sign in again.",
        )

    user = (
        db.query(User)
        .options(joinedload(User.role), joinedload(User.department), joinedload(User.student_profile))
        .filter(User.id == user_id, User.is_active == True)
        .first()
    )
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Account not found or inactive.")
    return user


def get_optional_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security),
    db: Session = Depends(get_db),
) -> Optional[User]:
    if not credentials:
        return None
    try:
        return get_current_user(credentials, db)
    except HTTPException:
        return None


def require_roles(*allowed_roles: str):
    def dependency(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role.name not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Access restricted to roles: {', '.join(allowed_roles)}.",
            )
        return current_user

    return dependency


def serialize_user(user: User) -> dict:
    profile = user.student_profile
    return {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "anon_alias": user.anon_alias,
        "role": user.role.name,
        "role_display": user.role.display_name,
        "department_id": user.department_id,
        "department_name": user.department.name if user.department else None,
        "department_code": user.department.code if user.department else None,
        "designation": user.designation,
        "phone": user.phone or "",
        "is_lead_counsellor": bool(user.is_lead_counsellor),
        "avatar_color": user.avatar_color,
        "student_profile": {
            "roll_number": profile.roll_number,
            "branch": profile.branch,
            "year": profile.year,
            "semester": profile.semester,
            "hostel_resident": profile.hostel_resident,
            "mentor_bio": profile.mentor_bio,
            "is_council_member": profile.is_council_member,
            "council_role": profile.council_role,
            "helpful_points": profile.helpful_points,
        }
        if profile
        else None,
    }
