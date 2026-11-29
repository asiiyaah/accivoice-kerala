import hashlib

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.hospital import Hospital
from app.models.incident_claim import IncidentClaim
from app.models.reporter import Reporter
from app.models.user import User
from app.routes.dependencies import get_current_user, get_optional_user, get_supabase_identity
from app.schemas.auth import ProfileBootstrapRequest, UserPublic
from app.schemas.claims import ClaimRequest
from app.time_utils import as_utc, utc_now

router = APIRouter(prefix="/api/auth", tags=["authentication"])


def public_user(db: Session, user: User) -> UserPublic:
    profile = UserPublic.model_validate(user)
    if user.role == "HOSPITAL" and user.hospital_id is not None:
        hospital = db.get(Hospital, user.hospital_id)
        return profile.model_copy(update={"hospital_name": hospital.name if hospital else None})
    return profile


@router.post("/register", response_model=UserPublic, status_code=status.HTTP_201_CREATED)
def register(
    payload: ProfileBootstrapRequest,
    claims: dict = Depends(get_supabase_identity),
    db: Session = Depends(get_db),
) -> UserPublic:
    """Create the application profile for an already authenticated Supabase identity."""
    auth_user_id = claims["sub"]
    email = claims.get("email")
    if not isinstance(email, str) or "@" not in email:
        raise HTTPException(status_code=401, detail="Supabase identity has no valid email")
    email = email.strip().lower()
    user = db.scalar(select(User).where(User.auth_user_id == auth_user_id))
    if user is not None:
        if user.email != email or user.role != "REPORTER":
            raise HTTPException(status_code=409, detail="This identity is already linked to another application account")
        return public_user(db, user)
    # Never auto-link an existing staff or legacy account by email alone.
    if db.scalar(select(User.id).where(User.email == email)) is not None:
        raise HTTPException(status_code=409, detail="An application account already uses this email; contact an administrator")
    user = User(name=payload.name, email=email, auth_user_id=auth_user_id, role="REPORTER")
    db.add(user)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="An application account already uses this email") from exc
    db.refresh(user)
    return public_user(db, user)


@router.post("/login", status_code=status.HTTP_410_GONE)
def login_removed() -> dict[str, str]:
    raise HTTPException(status_code=410, detail="Sign in through Supabase Auth")


@router.get("/me", response_model=UserPublic)
def current_user(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> UserPublic:
    return public_user(db, user)


def _get_pending_claim(token: str, db: Session) -> tuple[IncidentClaim, Reporter]:
    token_hash = hashlib.sha256(token.encode()).hexdigest()
    claim = db.scalar(select(IncidentClaim).where(IncidentClaim.token_hash == token_hash).with_for_update())
    now = utc_now()
    if claim is None or claim.claimed_at is not None or as_utc(claim.expires_at) <= as_utc(now):
        raise HTTPException(status_code=404, detail="Claim link is invalid or has expired")
    reporter = db.get(Reporter, claim.reporter_id)
    if reporter is None:
        raise HTTPException(status_code=404, detail="Claim link is invalid or has expired")
    return claim, reporter


@router.post("/claim/details")
def claim_details(payload: ClaimRequest, db: Session = Depends(get_db)) -> dict[str, str]:
    """A valid emailed claim link lets a guest learn which email to use to sign up."""
    claim, reporter = _get_pending_claim(payload.claim_token, db)
    return {"email": claim.email, "name": reporter.name}


@router.post("/claim", response_model=UserPublic)
def claim_incident(
    payload: ClaimRequest,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
) -> UserPublic:
    if current_user is None:
        raise HTTPException(status_code=401, detail="Sign in with Supabase Auth before claiming this report")
    if current_user.role != "REPORTER":
        raise HTTPException(status_code=403, detail="A reporter account is required to claim this report")
    claim, reporter = _get_pending_claim(payload.claim_token, db)
    if current_user.email != claim.email:
        raise HTTPException(status_code=403, detail="Sign in with the reporter account for this email")
    if reporter.user_id not in (None, current_user.id):
        raise HTTPException(status_code=409, detail="This reporter identity is linked to another account")
    reporter.user_id = current_user.id
    now = utc_now()
    claimed = db.execute(
        update(IncidentClaim)
        .where(IncidentClaim.id == claim.id, IncidentClaim.claimed_at.is_(None), IncidentClaim.expires_at > now)
        .values(user_id=current_user.id, claimed_at=now)
        .execution_options(synchronize_session=False)
    )
    if claimed.rowcount != 1:
        db.rollback()
        raise HTTPException(status_code=404, detail="Claim link is invalid or has already been used")
    db.commit()
    return public_user(db, current_user)
