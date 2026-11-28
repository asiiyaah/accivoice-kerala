from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models.hospital import Hospital
from app.models.incident import Incident
from app.models.user import User
from app.routes.dependencies import require_hospital
from app.schemas.hospital import HospitalAction
from app.schemas.incident import IncidentOut
from app.services.timeline import add_event

router = APIRouter(prefix="/api/hospital", tags=["hospital operations"])


def _hospital_incident(db: Session, user: User, incident_id: str) -> Incident:
    incident = db.scalar(
        select(Incident)
        .options(selectinload(Incident.timeline))
        .where(Incident.id == incident_id, Incident.hospital_id == user.hospital_id)
    )
    if incident is None:
        raise HTTPException(status_code=404, detail="Incident not found")
    return incident


def _transition(
    db: Session,
    incident: Incident,
    user: User,
    field: str,
    expected: set[str],
    target: str,
    event: str,
    message: str | None,
) -> Incident:
    current = getattr(incident, field)
    if current == target:
        return incident
    if current not in expected:
        raise HTTPException(status_code=409, detail=f"Cannot change {field} from {current} to {target}")
    setattr(incident, field, target)
    add_event(db, incident, event, message or event.replace("_", " ").title(), actor=user)
    db.commit()
    return incident


@router.get("/incidents", response_model=list[IncidentOut])
def list_hospital_incidents(
    db: Session = Depends(get_db),
    user: User = Depends(require_hospital),
) -> list[Incident]:
    return list(db.scalars(
        select(Incident)
        .options(selectinload(Incident.timeline))
        .where(Incident.hospital_id == user.hospital_id)
        .order_by(Incident.created_at.desc())
    ).all())


@router.get("/incidents/{incident_id}", response_model=IncidentOut)
def read_hospital_incident(
    incident_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(require_hospital),
) -> Incident:
    return _hospital_incident(db, user, incident_id)


@router.post("/incidents/{incident_id}/accept", response_model=IncidentOut)
def accept_incident(
    incident_id: str,
    payload: HospitalAction,
    db: Session = Depends(get_db),
    user: User = Depends(require_hospital),
) -> Incident:
    incident = _hospital_incident(db, user, incident_id)
    return _transition(db, incident, user, "hospital_status", {"NOTIFIED"}, "ACCEPTED", "HOSPITAL_ACCEPTED", payload.message)


@router.post("/incidents/{incident_id}/decline", response_model=IncidentOut)
def decline_incident(
    incident_id: str,
    payload: HospitalAction,
    db: Session = Depends(get_db),
    user: User = Depends(require_hospital),
) -> Incident:
    incident = _hospital_incident(db, user, incident_id)
    return _transition(db, incident, user, "hospital_status", {"NOTIFIED"}, "DECLINED", "HOSPITAL_DECLINED", payload.message)


AMBULANCE_STEPS = {
    "request": ({"NOT_REQUIRED"}, "REQUESTED", "AMBULANCE_REQUESTED"),
    "dispatch": ({"REQUESTED"}, "DISPATCHED", "AMBULANCE_DISPATCHED"),
    "en-route": ({"DISPATCHED"}, "EN_ROUTE", "AMBULANCE_EN_ROUTE"),
    "arrived": ({"EN_ROUTE"}, "ARRIVED", "AMBULANCE_ARRIVED"),
}


@router.post("/incidents/{incident_id}/ambulance/{action}", response_model=IncidentOut)
def update_ambulance(
    incident_id: str,
    action: str,
    payload: HospitalAction,
    db: Session = Depends(get_db),
    user: User = Depends(require_hospital),
) -> Incident:
    if action not in AMBULANCE_STEPS:
        raise HTTPException(status_code=404, detail="Ambulance action not found")
    expected, target, event = AMBULANCE_STEPS[action]
    incident = _hospital_incident(db, user, incident_id)
    if incident.hospital_status != "ACCEPTED":
        raise HTTPException(status_code=409, detail="Hospital must accept the incident before ambulance response")
    return _transition(db, incident, user, "ambulance_status", expected, target, event, payload.message)
