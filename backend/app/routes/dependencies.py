from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt.exceptions import InvalidTokenError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User
from app.services.auth import validate_supabase_access_token

bearer_scheme = HTTPBearer(auto_error=False)


def get_supabase_identity(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> dict:
    unauthorized = HTTPException(
        status_code=401,
        detail="Invalid or missing authentication credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise unauthorized
    try:
        return validate_supabase_access_token(credentials.credentials)
    except InvalidTokenError:
        raise unauthorized


def get_current_user(
    claims: dict = Depends(get_supabase_identity),
    db: Session = Depends(get_db),
) -> User:
    user = db.scalar(select(User).where(User.auth_user_id == claims["sub"]))
    if user is None:
        raise HTTPException(status_code=404, detail="Application profile has not been created for this identity")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="This account is inactive")
    if user.role == "HOSPITAL" and (user.hospital is None or not user.hospital.active):
        raise HTTPException(status_code=403, detail="This account is inactive")
    return user


def get_optional_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User | None:
    if credentials is None:
        return None
    if credentials.scheme.lower() != "bearer":
        raise HTTPException(status_code=401, detail="Invalid authentication scheme", headers={"WWW-Authenticate": "Bearer"})
    try:
        claims = validate_supabase_access_token(credentials.credentials)
    except InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid authentication credentials", headers={"WWW-Authenticate": "Bearer"})
    user = db.scalar(select(User).where(User.auth_user_id == claims["sub"]))
    if user is None:
        raise HTTPException(status_code=401, detail="Invalid authentication credentials", headers={"WWW-Authenticate": "Bearer"})
    if not user.is_active or (user.role == "HOSPITAL" and (user.hospital is None or not user.hospital.active)):
        raise HTTPException(status_code=403, detail="This account is inactive")
    return user


def require_reporter(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role != "REPORTER":
        raise HTTPException(status_code=403, detail="Reporter role required")
    return current_user


def require_police(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role != "POLICE":
        raise HTTPException(status_code=403, detail="Police role required")
    return current_user


def require_police_or_admin(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role not in {"POLICE", "ADMIN"}:
        raise HTTPException(status_code=403, detail="Police or admin role required")
    return current_user


def require_admin(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role != "ADMIN":
        raise HTTPException(status_code=403, detail="Admin role required")
    return current_user


def require_hospital(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> User:
    if current_user.role != "HOSPITAL" or current_user.hospital_id is None:
        raise HTTPException(status_code=403, detail="Hospital role required")
    from app.models.hospital import Hospital

    hospital = db.get(Hospital, current_user.hospital_id)
    if hospital is None or not hospital.active or not current_user.is_active:
        raise HTTPException(status_code=403, detail="Hospital account is inactive")
    return current_user


# ---- Admin scope ----------------------------------------------------------------------
# ADMIN is the state-level administrator (all districts). DISTRICT_ADMIN manages one
# district: its hospitals, their staff, and read-only views of its incidents.


def require_any_admin(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role == "DISTRICT_ADMIN" and not current_user.district:
        raise HTTPException(status_code=403, detail="District admin has no district assigned")
    if current_user.role not in {"ADMIN", "DISTRICT_ADMIN"}:
        raise HTTPException(status_code=403, detail="Admin role required")
    return current_user


def admin_district(user: User) -> str | None:
    """The district an admin is limited to, or None for the state admin (all districts)."""
    return user.district if user.role == "DISTRICT_ADMIN" else None


def require_incident_viewer(current_user: User = Depends(get_current_user)) -> User:
    """Police and state admins see all incidents; district admins see their district (read-only)."""
    if current_user.role == "DISTRICT_ADMIN":
        return require_any_admin(current_user)
    if current_user.role not in {"POLICE", "ADMIN"}:
        raise HTTPException(status_code=403, detail="Police or admin role required")
    return current_user
