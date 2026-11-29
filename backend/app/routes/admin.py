"""Administration: hospitals, hospital staff, district admins and the audit log.

Two admin levels (police officer accounts are state-admin only):
- ADMIN (state): everything, in every district; creates district admins.
- DISTRICT_ADMIN: hospitals and hospital staff in their own district only.

Scope is enforced here, server-side. Out-of-scope records answer 404 so a district
admin cannot learn what exists elsewhere. Every change writes an audit entry in the
same transaction as the change itself.
"""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.audit_log import AuditLog
from app.models.hospital import Hospital
from app.models.user import User
from app.routes.dependencies import admin_district, require_admin, require_any_admin
from app.schemas.auth import UserPublic
from app.schemas.hospital import (
    AuditLogOut,
    DistrictAdminCreate,
    DistrictAdminUpdate,
    DistrictOut,
    HospitalCreate,
    HospitalOut,
    HospitalUpdate,
    HospitalUserCreate,
    HospitalUserUpdate,
)
from app.services import audit
from app.services.auth import (
    create_supabase_auth_user,
    find_confirmed_supabase_user,
    update_supabase_auth_user,
)
from app.services.districts import KERALA_DISTRICTS, district_for

router = APIRouter(prefix="/api/admin", tags=["administration"])
districts_router = APIRouter(prefix="/api/districts", tags=["districts"])

HOSPITAL_FIELDS = ("name", "phone", "email", "address", "latitude", "longitude", "active", "district")
USER_FIELDS = ("name", "email", "is_active", "district")


@districts_router.get("", response_model=list[DistrictOut])
def list_districts() -> list[DistrictOut]:
    """Kerala's districts (public reference data)."""
    return [DistrictOut(**d.__dict__) for d in KERALA_DISTRICTS]


# ---- Scope helpers ----------------------------------------------------------------------


def _scoped_hospital(db: Session, admin: User, hospital_id: int) -> Hospital:
    hospital = db.get(Hospital, hospital_id)
    scope = admin_district(admin)
    if hospital is None or (scope is not None and hospital.district != scope):
        raise HTTPException(status_code=404, detail="Hospital not found")
    return hospital


def _commit(db: Session, conflict_detail: str) -> None:
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail=conflict_detail) from exc


def _new_staff_identity(db: Session, email: str, password: str, name: str) -> str:
    if db.scalar(select(User.id).where(User.email == email)) is not None:
        raise HTTPException(status_code=409, detail="An account with this email already exists")
    identity = create_supabase_auth_user(email, password, name)
    auth_user_id = identity.get("id")
    if not auth_user_id:
        raise HTTPException(status_code=502, detail="Supabase did not return an account identity")
    return auth_user_id


# ---- Hospitals --------------------------------------------------------------------------


@router.post("/hospitals", response_model=HospitalOut, status_code=status.HTTP_201_CREATED)
def create_hospital(payload: HospitalCreate, db: Session = Depends(get_db), admin: User = Depends(require_any_admin)) -> Hospital:
    values = payload.model_dump()
    scope = admin_district(admin)
    if scope is not None:
        if values["district"] not in (None, scope):
            raise HTTPException(status_code=403, detail="District admins can only add hospitals in their own district")
        values["district"] = scope
    elif values["district"] is None:
        values["district"] = district_for(values["latitude"], values["longitude"])
    hospital = Hospital(**values)
    db.add(hospital)
    try:
        db.flush()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="A hospital with this name already exists") from exc
    audit.record(db, admin, "hospital.created", "hospital", hospital.id, hospital.district,
                 audit.diff({}, audit.snapshot(hospital, HOSPITAL_FIELDS)))
    _commit(db, "A hospital with this name already exists")
    db.refresh(hospital)
    return hospital


@router.get("/hospitals", response_model=list[HospitalOut])
def list_hospitals(
    district: str | None = Query(default=None, max_length=8),
    db: Session = Depends(get_db),
    admin: User = Depends(require_any_admin),
) -> list[Hospital]:
    query = select(Hospital).order_by(Hospital.name)
    scope = admin_district(admin) or (district.upper() if district else None)
    if scope is not None:
        query = query.where(Hospital.district == scope)
    return list(db.scalars(query).all())


@router.get("/hospitals/{hospital_id}", response_model=HospitalOut)
def read_hospital(hospital_id: int, db: Session = Depends(get_db), admin: User = Depends(require_any_admin)) -> Hospital:
    return _scoped_hospital(db, admin, hospital_id)


@router.patch("/hospitals/{hospital_id}", response_model=HospitalOut)
def update_hospital(
    hospital_id: int,
    payload: HospitalUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_any_admin),
) -> Hospital:
    hospital = _scoped_hospital(db, admin, hospital_id)
    values = payload.model_dump(exclude_unset=True)
    if any(values.get(field) is None for field in ("name", "address", "active") if field in values):
        raise HTTPException(status_code=422, detail="Hospital name, address, and active state cannot be null")
    scope = admin_district(admin)
    if scope is not None and "district" in values and values["district"] != scope:
        raise HTTPException(status_code=403, detail="District admins cannot move hospitals to another district")
    before = audit.snapshot(hospital, HOSPITAL_FIELDS)
    for field, value in values.items():
        setattr(hospital, field, value)
    changes = audit.diff(before, audit.snapshot(hospital, HOSPITAL_FIELDS))
    if changes:
        action = "hospital.updated"
        if list(changes) == ["active"]:
            action = "hospital.activated" if hospital.active else "hospital.deactivated"
        audit.record(db, admin, action, "hospital", hospital.id, hospital.district, changes)
    _commit(db, "A hospital with this name already exists")
    db.refresh(hospital)
    return hospital


# ---- Hospital staff ---------------------------------------------------------------------


@router.post("/hospitals/{hospital_id}/users", response_model=UserPublic, status_code=status.HTTP_201_CREATED)
def create_hospital_user(
    hospital_id: int,
    payload: HospitalUserCreate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_any_admin),
) -> User:
    hospital = _scoped_hospital(db, admin, hospital_id)
    if not hospital.active:
        raise HTTPException(status_code=409, detail="Cannot create users for an inactive hospital")
    email = payload.email.strip().lower()
    auth_user_id = _new_staff_identity(db, email, payload.password, payload.name.strip())
    user = User(name=payload.name.strip(), email=email, auth_user_id=auth_user_id, role="HOSPITAL", hospital_id=hospital.id)
    db.add(user)
    try:
        db.flush()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="An account with this email already exists") from exc
    audit.record(db, admin, "hospital_user.created", "user", user.id, hospital.district,
                 {"email": {"from": None, "to": email}, "hospital_id": {"from": None, "to": hospital.id}})
    _commit(db, "An account with this email already exists")
    db.refresh(user)
    return user


@router.get("/hospitals/{hospital_id}/users", response_model=list[UserPublic])
def list_hospital_users(
    hospital_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(require_any_admin),
) -> list[User]:
    _scoped_hospital(db, admin, hospital_id)
    return list(db.scalars(
        select(User)
        .where(User.role == "HOSPITAL", User.hospital_id == hospital_id)
        .order_by(User.name, User.id)
    ).all())


@router.post("/users/{user_id}/link-identity", response_model=UserPublic)
def link_existing_staff_identity(
    user_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
) -> User:
    """Link an existing staff profile to its verified Supabase identity by exact email (state admin)."""
    user = db.get(User, user_id)
    if user is None or user.role not in {"POLICE", "HOSPITAL", "ADMIN", "DISTRICT_ADMIN"}:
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
    audit.record(db, admin, "staff.identity_linked", "user", user.id, user.district, {"auth_user_id": "changed"})
    _commit(db, "Supabase identity is already linked to another application user")
    db.refresh(user)
    return user


def _apply_identity_update(db: Session, user: User, values: dict) -> dict:
    """Apply name/email/password/is_active changes (and Supabase identity); return audit changes."""
    if any(values[field] is None for field in ("name", "email", "password", "is_active") if field in values):
        raise HTTPException(status_code=422, detail="User fields cannot be null")
    if "email" in values:
        values["email"] = values["email"].strip().lower()
        if db.scalar(select(User.id).where(User.email == values["email"], User.id != user.id)) is not None:
            raise HTTPException(status_code=409, detail="An account with this email already exists")
    if values.get("name") is not None:
        values["name"] = values["name"].strip()
    identity_changes: dict[str, object] = {}
    if "email" in values:
        identity_changes["email"] = values["email"]
    password_changed = "password" in values
    if password_changed:
        identity_changes["password"] = values.pop("password")
    if "name" in values:
        identity_changes["user_metadata"] = {"name": values["name"]}
    if identity_changes and user.auth_user_id:
        update_supabase_auth_user(user.auth_user_id, **identity_changes)
    before = audit.snapshot(user, USER_FIELDS)
    for field, value in values.items():
        setattr(user, field, value)
    changes = audit.diff(before, audit.snapshot(user, USER_FIELDS))
    if password_changed:
        changes["password"] = "changed"
    return changes


def _user_action(prefix: str, changes: dict) -> str:
    if list(changes) == ["is_active"]:
        return f"{prefix}.{'activated' if changes['is_active']['to'] else 'deactivated'}"
    if list(changes) == ["password"]:
        return f"{prefix}.password_reset"
    return f"{prefix}.updated"


@router.patch("/users/{user_id}", response_model=UserPublic)
def update_hospital_user(
    user_id: int,
    payload: HospitalUserUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_any_admin),
) -> User:
    user = db.get(User, user_id)
    scope = admin_district(admin)
    if (
        user is None
        or user.role != "HOSPITAL"
        or (scope is not None and (user.hospital is None or user.hospital.district != scope))
    ):
        raise HTTPException(status_code=404, detail="Hospital user not found")
    changes = _apply_identity_update(db, user, payload.model_dump(exclude_unset=True))
    if changes:
        audit.record(db, admin, _user_action("hospital_user", changes), "user", user.id,
                     user.hospital.district if user.hospital else None, changes)
    _commit(db, "An account with this email already exists")
    db.refresh(user)
    return user


# ---- District admins (state admin only) -------------------------------------------------


@router.get("/district-admins", response_model=list[UserPublic])
def list_district_admins(
    district: str | None = Query(default=None, max_length=8),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> list[User]:
    query = select(User).where(User.role == "DISTRICT_ADMIN").order_by(User.district, User.name)
    if district:
        query = query.where(User.district == district.upper())
    return list(db.scalars(query).all())


@router.post("/district-admins", response_model=UserPublic, status_code=status.HTTP_201_CREATED)
def create_district_admin(
    payload: DistrictAdminCreate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
) -> User:
    email = payload.email.strip().lower()
    auth_user_id = _new_staff_identity(db, email, payload.password, payload.name.strip())
    user = User(name=payload.name.strip(), email=email, auth_user_id=auth_user_id, role="DISTRICT_ADMIN", district=payload.district)
    db.add(user)
    try:
        db.flush()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="An account with this email already exists") from exc
    audit.record(db, admin, "district_admin.created", "user", user.id, user.district,
                 {"email": {"from": None, "to": email}, "district": {"from": None, "to": user.district}})
    _commit(db, "An account with this email already exists")
    db.refresh(user)
    return user


@router.patch("/district-admins/{user_id}", response_model=UserPublic)
def update_district_admin(
    user_id: int,
    payload: DistrictAdminUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
) -> User:
    user = db.get(User, user_id)
    if user is None or user.role != "DISTRICT_ADMIN":
        raise HTTPException(status_code=404, detail="District admin not found")
    values = payload.model_dump(exclude_unset=True)
    if "district" in values and values["district"] is None:
        raise HTTPException(status_code=422, detail="A district admin must have a district")
    changes = _apply_identity_update(db, user, values)
    if changes:
        audit.record(db, admin, _user_action("district_admin", changes), "user", user.id, user.district, changes)
    _commit(db, "An account with this email already exists")
    db.refresh(user)
    return user


# ---- Police officers (state admin only) -------------------------------------------------
# Police accounts sign in to the statewide control room, so they carry no district.


@router.get("/police-users", response_model=list[UserPublic])
def list_police_users(db: Session = Depends(get_db), _: User = Depends(require_admin)) -> list[User]:
    return list(db.scalars(select(User).where(User.role == "POLICE").order_by(User.name, User.id)).all())


@router.post("/police-users", response_model=UserPublic, status_code=status.HTTP_201_CREATED)
def create_police_user(
    payload: HospitalUserCreate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
) -> User:
    email = payload.email.strip().lower()
    auth_user_id = _new_staff_identity(db, email, payload.password, payload.name.strip())
    user = User(name=payload.name.strip(), email=email, auth_user_id=auth_user_id, role="POLICE")
    db.add(user)
    try:
        db.flush()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="An account with this email already exists") from exc
    audit.record(db, admin, "police_user.created", "user", user.id, None, {"email": {"from": None, "to": email}})
    _commit(db, "An account with this email already exists")
    db.refresh(user)
    return user


@router.patch("/police-users/{user_id}", response_model=UserPublic)
def update_police_user(
    user_id: int,
    payload: HospitalUserUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
) -> User:
    user = db.get(User, user_id)
    if user is None or user.role != "POLICE":
        raise HTTPException(status_code=404, detail="Police user not found")
    changes = _apply_identity_update(db, user, payload.model_dump(exclude_unset=True))
    if changes:
        audit.record(db, admin, _user_action("police_user", changes), "user", user.id, None, changes)
    _commit(db, "An account with this email already exists")
    db.refresh(user)
    return user


# ---- Audit log --------------------------------------------------------------------------


@router.get("/audit-log", response_model=list[AuditLogOut])
def read_audit_log(
    district: str | None = Query(default=None, max_length=8),
    limit: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db),
    admin: User = Depends(require_any_admin),
) -> list[AuditLog]:
    """Newest first. District admins only see their own district's entries."""
    query = select(AuditLog).order_by(AuditLog.created_at.desc(), AuditLog.id.desc()).limit(limit)
    scope = admin_district(admin) or (district.upper() if district else None)
    if scope is not None:
        query = query.where(AuditLog.district == scope)
    return list(db.scalars(query).all())
