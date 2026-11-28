import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt.exceptions import InvalidTokenError
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User
from app.services.auth import settings

bearer_scheme = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    unauthorized = HTTPException(
        status_code=401,
        detail="Invalid or missing authentication credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise unauthorized
    return _get_user_from_token(credentials.credentials, db, unauthorized)


def get_optional_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User | None:
    if credentials is None:
        return None
    if credentials.scheme.lower() != "bearer":
        raise HTTPException(status_code=401, detail="Invalid authentication scheme", headers={"WWW-Authenticate": "Bearer"})
    unauthorized = HTTPException(
        status_code=401,
        detail="Invalid authentication credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    return _get_user_from_token(credentials.credentials, db, unauthorized)


def _get_user_from_token(token: str, db: Session, unauthorized: HTTPException) -> User:
    try:
        payload = jwt.decode(
            token,
            settings.jwt_secret_key,
            algorithms=[settings.jwt_algorithm],
        )
        user_id = int(payload["sub"])
    except (InvalidTokenError, KeyError, TypeError, ValueError):
        raise unauthorized
    user = db.get(User, user_id)
    if user is None:
        raise unauthorized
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
