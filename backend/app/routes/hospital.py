import logging

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models.hospital import Hospital
from app.models.incident import Incident, IncidentEvent
from app.models.user import User
from app.routes.dependencies import require_hospital
from app.schemas.hospital import HospitalAction
from app.schemas.incident import IncidentOut
from app.services.email import EmailService, get_email_service
from app.services.hospital_service import find_nearby_hospitals
from app.services.timeline import add_event

router = APIRouter(prefix="/api/hospital", tags=["hospital operations"])
logger = logging.getLogger(__name__)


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
    email_service: EmailService = Depends(get_email_service),
) -> Incident:
    incident = _hospital_incident(db, user, incident_id)
    if incident.hospital_status == "DECLINED":
        return incident
    if incident.hospital_status != "NOTIFIED":
        raise HTTPException(status_code=409, detail=f"Cannot decline incident after {incident.hospital_status}")

    declined_hospital_id = user.hospital_id
    add_event(db, incident, "HOSPITAL_DECLINED", payload.message or "Hospital declined the incident", actor=user)
    previous_declines = db.execute(
        select(User.hospital_id)
        .join(IncidentEvent, IncidentEvent.actor_id == User.id)
        .where(
            IncidentEvent.incident_id == incident.id,
            IncidentEvent.event == "HOSPITAL_DECLINED",
            IncidentEvent.actor_role == "HOSPITAL",
        )
    ).scalars().all()
    excluded_hospital_ids = set(previous_declines)
    excluded_hospital_ids.add(declined_hospital_id)
    next_hospital = None
    if incident.latitude is not None and incident.longitude is not None:
        next_hospital = next((
            candidate for candidate in find_nearby_hospitals(db, incident.latitude, incident.longitude, limit=10000)
            if candidate.hospital.id not in excluded_hospital_ids
        ), None)

    if next_hospital is None:
        incident.hospital_id = None
        incident.hospital_status = "PENDING"
        add_event(db, incident, "HOSPITAL_REASSIGNMENT_PENDING", "No other active hospital is available", actor=user)
    else:
        incident.hospital_id = next_hospital.hospital.id
        incident.hospital_status = "NOTIFIED"
        add_event(db, incident, "HOSPITAL_REASSIGNED", f"Incident reassigned to {next_hospital.hospital.name}", actor=user)
        add_event(db, incident, "HOSPITAL_NOTIFIED", "Newly assigned hospital notified", actor=user)
    db.commit()

    if next_hospital is not None and next_hospital.hospital.email:
        try:
            email_service.send_hospital_assignment(
                recipient=next_hospital.hospital.email,
                incident_id=incident.id,
                location=incident.location,
                priority=incident.priority,
                distance_km=next_hospital.distance_km,
            )
        except Exception:
            # Assignment state is already committed; notification is best-effort.
            logger.warning("Hospital reassignment email delivery failed for incident %s", incident.id)
    return incident


AMBULANCE_STEPS = {
    "request": ({"NOT_REQUIRED"}, "REQUESTED", "AMBULANCE_REQUESTED"),
    "dispatch": ({"REQUESTED"}, "DISPATCHED", "AMBULANCE_DISPATCHED"),
    "en-route": ({"DISPATCHED"}, "EN_ROUTE", "AMBULANCE_EN_ROUTE"),
    "arrived": ({"EN_ROUTE"}, "ARRIVED", "AMBULANCE_ARRIVED"),
    "transporting": ({"ARRIVED"}, "TRANSPORTING", "AMBULANCE_TRANSPORTING"),
    "at-hospital": ({"TRANSPORTING"}, "AT_HOSPITAL", "AMBULANCE_AT_HOSPITAL"),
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
