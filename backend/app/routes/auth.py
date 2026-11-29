import hashlib

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.incident_claim import IncidentClaim
from app.models.incident import utc_now
from app.models.hospital import Hospital
from app.models.reporter import Reporter
from app.models.user import User
from app.routes.dependencies import get_current_user, get_optional_user
from app.schemas.auth import LoginRequest, RegisterRequest, TokenResponse, UserPublic
from app.schemas.claims import ClaimRequest
from app.services.auth import create_access_token, hash_password, verify_password

router = APIRouter(prefix="/api/auth", tags=["authentication"])


def public_user(db: Session, user: User) -> UserPublic:
    profile = UserPublic.model_validate(user)
    if user.role == "HOSPITAL" and user.hospital_id is not None:
        hospital = db.get(Hospital, user.hospital_id)
        return profile.model_copy(update={"hospital_name": hospital.name if hospital else None})
    return profile


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)) -> TokenResponse:
    if db.scalar(select(User.id).where(User.email == payload.email)) is not None:
        raise HTTPException(status_code=409, detail="An account with this email already exists")
    user = User(
        name=payload.name,
        email=payload.email,
        password_hash=hash_password(payload.password),
        role="REPORTER",
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="An account with this email already exists") from exc
    db.refresh(user)
    return TokenResponse(access_token=create_access_token(user.id), user=public_user(db, user))


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> TokenResponse:
    user = db.scalar(select(User).where(User.email == payload.email))
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=401,
            detail="Invalid email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not user.is_active or (user.role == "HOSPITAL" and (user.hospital is None or not user.hospital.active)):
        raise HTTPException(status_code=403, detail="This account is inactive")
    return TokenResponse(access_token=create_access_token(user.id), user=public_user(db, user))


@router.get("/me", response_model=UserPublic)
def current_user(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> UserPublic:
    return public_user(db, user)


@router.post("/claim", response_model=TokenResponse)
def claim_incident(
    payload: ClaimRequest,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
) -> TokenResponse:
    token_hash = hashlib.sha256(payload.claim_token.encode()).hexdigest()
    claim = db.scalar(
        select(IncidentClaim)
        .where(IncidentClaim.token_hash == token_hash)
        .with_for_update()
    )
    now = utc_now()
    if claim is None or claim.claimed_at is not None:
        raise HTTPException(status_code=404, detail="Claim link is invalid or has already been used")
    expires_at = claim.expires_at
    if expires_at.tzinfo is not None:
        expires_at = expires_at.replace(tzinfo=None)
    if expires_at <= now:
        raise HTTPException(status_code=404, detail="Claim link is invalid or has expired")
    reporter = db.get(Reporter, claim.reporter_id)
    if reporter is None:
        raise HTTPException(status_code=404, detail="Claim link is invalid or has expired")

    if current_user is not None:
        if current_user.role != "REPORTER" or current_user.email != claim.email:
            raise HTTPException(status_code=403, detail="Sign in with the reporter account for this email")
        user = current_user
    else:
        user = db.scalar(select(User).where(User.email == claim.email))
        if user is not None:
            raise HTTPException(status_code=409, detail="An account already exists; sign in and retry this claim")
        if not payload.password:
            raise HTTPException(status_code=422, detail="A password is required to create the reporter account")
        name = (payload.name or reporter.name).strip()
        if not name:
            raise HTTPException(status_code=422, detail="A name is required to create the reporter account")
        user = User(
            name=name,
            email=claim.email,
            password_hash=hash_password(payload.password),
            role="REPORTER",
        )
        db.add(user)
        db.flush()

    if reporter.user_id not in (None, user.id):
        raise HTTPException(status_code=409, detail="This reporter identity is linked to another account")
    reporter.user_id = user.id
    claimed = db.execute(
        update(IncidentClaim)
        .where(
            IncidentClaim.id == claim.id,
            IncidentClaim.claimed_at.is_(None),
            IncidentClaim.expires_at > now,
        )
        .values(user_id=user.id, claimed_at=now)
    )
    if claimed.rowcount != 1:
        db.rollback()
        raise HTTPException(status_code=404, detail="Claim link is invalid or has already been used")
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Unable to create or link the reporter account") from exc
    db.refresh(user)
    return TokenResponse(access_token=create_access_token(user.id), user=user)
