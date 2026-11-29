from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.hospital import Hospital
from app.models.user import User
from app.routes.dependencies import require_admin
from app.schemas.auth import UserPublic
from app.schemas.hospital import HospitalCreate, HospitalOut, HospitalUpdate, HospitalUserCreate, HospitalUserUpdate
from app.services.auth import (
    create_supabase_auth_user,
    find_confirmed_supabase_user,
    update_supabase_auth_user,
)

router = APIRouter(prefix="/api/admin", tags=["administration"])


@router.post("/hospitals", response_model=HospitalOut, status_code=status.HTTP_201_CREATED)
def create_hospital(payload: HospitalCreate, db: Session = Depends(get_db), _: User = Depends(require_admin)) -> Hospital:
    hospital = Hospital(**payload.model_dump())
    db.add(hospital)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="A hospital with this name already exists") from exc
    db.refresh(hospital)
    return hospital


@router.get("/hospitals", response_model=list[HospitalOut])
def list_hospitals(db: Session = Depends(get_db), _: User = Depends(require_admin)) -> list[Hospital]:
    return list(db.scalars(select(Hospital).order_by(Hospital.name)).all())


@router.get("/hospitals/{hospital_id}", response_model=HospitalOut)
def read_hospital(hospital_id: int, db: Session = Depends(get_db), _: User = Depends(require_admin)) -> Hospital:
    hospital = db.get(Hospital, hospital_id)
    if hospital is None:
        raise HTTPException(status_code=404, detail="Hospital not found")
    return hospital


@router.patch("/hospitals/{hospital_id}", response_model=HospitalOut)
def update_hospital(
    hospital_id: int,
    payload: HospitalUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> Hospital:
    hospital = db.get(Hospital, hospital_id)
    if hospital is None:
        raise HTTPException(status_code=404, detail="Hospital not found")
    values = payload.model_dump(exclude_unset=True)
    if any(values.get(field) is None for field in ("name", "address", "active") if field in values):
        raise HTTPException(status_code=422, detail="Hospital name, address, and active state cannot be null")
    for field, value in values.items():
        setattr(hospital, field, value)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="A hospital with this name already exists") from exc
    db.refresh(hospital)
    return hospital


@router.post("/hospitals/{hospital_id}/users", response_model=UserPublic, status_code=status.HTTP_201_CREATED)
def create_hospital_user(
    hospital_id: int,
    payload: HospitalUserCreate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> User:
    hospital = db.get(Hospital, hospital_id)
    if hospital is None:
        raise HTTPException(status_code=404, detail="Hospital not found")
    if not hospital.active:
        raise HTTPException(status_code=409, detail="Cannot create users for an inactive hospital")
    email = payload.email.strip().lower()
    if db.scalar(select(User.id).where(User.email == email)) is not None:
        raise HTTPException(status_code=409, detail="An account with this email already exists")
    identity = create_supabase_auth_user(email, payload.password, payload.name.strip())
    auth_user_id = identity.get("id")
    if not auth_user_id:
        raise HTTPException(status_code=502, detail="Supabase did not return an account identity")
    user = User(
        name=payload.name.strip(),
        email=email,
        auth_user_id=auth_user_id,
        role="HOSPITAL",
        hospital_id=hospital.id,
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="An account with this email already exists") from exc
    db.refresh(user)
    return user


@router.get("/hospitals/{hospital_id}/users", response_model=list[UserPublic])
def list_hospital_users(
    hospital_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> list[User]:
    if db.get(Hospital, hospital_id) is None:
        raise HTTPException(status_code=404, detail="Hospital not found")
    return list(db.scalars(
        select(User)
        .where(User.role == "HOSPITAL", User.hospital_id == hospital_id)
        .order_by(User.name, User.id)
    ).all())


@router.post("/users/{user_id}/link-identity", response_model=UserPublic)
def link_existing_staff_identity(
    user_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> User:
    """Link an existing staff profile to its verified Supabase identity by exact email."""
    user = db.get(User, user_id)
    if user is None or user.role not in {"POLICE", "HOSPITAL", "ADMIN"}:
        raise HTTPException(status_code=404, detail="Staff account not found")
    if user.auth_user_id:
        return user
    identity = find_confirmed_supabase_user(user.email)
    if identity is None:
        raise HTTPException(
            status_code=404,
            detail="No email-confirmed Supabase account exists for this staff email",
        )
    auth_user_id = identity["id"]
    existing = db.scalar(select(User).where(User.auth_user_id == auth_user_id))
    if existing is not None and existing.id != user.id:
        raise HTTPException(status_code=409, detail="Supabase identity is already linked to another application user")
    user.auth_user_id = auth_user_id
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Supabase identity is already linked to another application user") from exc
    db.refresh(user)
    return user


@router.patch("/users/{user_id}", response_model=UserPublic)
def update_hospital_user(
    user_id: int,
    payload: HospitalUserUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> User:
    user = db.get(User, user_id)
    if user is None or user.role != "HOSPITAL":
        raise HTTPException(status_code=404, detail="Hospital user not found")
    values = payload.model_dump(exclude_unset=True)
    if any(values[field] is None for field in ("name", "email", "password", "is_active") if field in values):
        raise HTTPException(status_code=422, detail="Hospital user fields cannot be null")
    if "email" in values:
        values["email"] = values["email"].strip().lower()
        if db.scalar(select(User.id).where(User.email == values["email"], User.id != user.id)) is not None:
            raise HTTPException(status_code=409, detail="An account with this email already exists")
    if values.get("name") is not None:
        values["name"] = values["name"].strip()
    identity_changes: dict[str, object] = {}
    if "email" in values:
        identity_changes["email"] = values["email"]
    if "password" in values:
        identity_changes["password"] = values.pop("password")
    if "name" in values:
        identity_changes["user_metadata"] = {"name": values["name"]}
    if identity_changes and user.auth_user_id:
        update_supabase_auth_user(user.auth_user_id, **identity_changes)
    for field, value in values.items():
        setattr(user, field, value)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="An account with this email already exists") from exc
    db.refresh(user)
    return user
