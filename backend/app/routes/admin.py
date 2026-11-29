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
from app.services.auth import hash_password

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
    user = User(
        name=payload.name.strip(),
        email=email,
        password_hash=hash_password(payload.password),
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
    if values.get("name") is not None:
        values["name"] = values["name"].strip()
    if values.get("password") is not None:
        values["password_hash"] = hash_password(values.pop("password"))
    for field, value in values.items():
        setattr(user, field, value)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="An account with this email already exists") from exc
    db.refresh(user)
    return user
