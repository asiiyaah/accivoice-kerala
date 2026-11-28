from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models.incident import Incident
from app.models.user import User
from app.routes.dependencies import get_current_user, require_police, require_reporter
from app.schemas.incident import IncidentCreate, IncidentOut, IncidentStatus, Priority
from app.services.timeline import add_event

router = APIRouter(prefix="/api/incidents", tags=["incidents"])


def get_incident(db: Session, incident_id: str) -> Incident:
    incident = db.scalar(
        select(Incident).options(selectinload(Incident.timeline)).where(Incident.id == incident_id)
    )
    if incident is None:
        raise HTTPException(status_code=404, detail=f"Incident {incident_id} not found")
    return incident


def next_incident_id(db: Session) -> str:
    # IDs are monotonically increasing for the hackathon SQLite deployment.
    ids = db.scalars(select(Incident.id)).all()
    numbers = [int(value[4:]) for value in ids if value.startswith("ACC-") and value[4:].isdigit()]
    return f"ACC-{max([1000, *numbers]) + 1}"


@router.post("", response_model=IncidentOut, status_code=status.HTTP_201_CREATED)
def create_incident(
    payload: IncidentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_reporter),
) -> Incident:
    incident = Incident(id=next_incident_id(db), reporter_id=current_user.id, **payload.model_dump())
    db.add(incident)
    add_event(db, incident, "ACCIDENT_REPORTED", f"Accident reported at {incident.location}")
    db.commit()
    return get_incident(db, incident.id)


@router.get("", response_model=list[IncidentOut])
def list_incidents(
    status_filter: IncidentStatus | None = Query(default=None, alias="status"),
    priority: Priority | None = None,
    db: Session = Depends(get_db),
    _: User = Depends(require_police),
) -> list[Incident]:
    query = select(Incident).options(selectinload(Incident.timeline)).order_by(Incident.created_at.desc())
    if status_filter is not None:
        query = query.where(Incident.status == status_filter)
    if priority is not None:
        query = query.where(Incident.priority == priority)
    return list(db.scalars(query).all())


@router.get("/{incident_id}", response_model=IncidentOut)
def read_incident(
    incident_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Incident:
    incident = get_incident(db, incident_id)
    if current_user.role == "REPORTER" and incident.reporter_id != current_user.id:
        # Avoid revealing whether another reporter's incident exists.
        raise HTTPException(status_code=404, detail=f"Incident {incident_id} not found")
    return incident
