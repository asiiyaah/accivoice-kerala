import hashlib
import logging
import secrets
from datetime import timedelta
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.config import settings
from app.database import get_db
from app.models.incident import Incident, utc_now
from app.models.incident_claim import IncidentClaim
from app.models.reporter import Reporter
from app.models.user import User
from app.routes.dependencies import get_current_user, get_optional_user, require_police_or_admin, require_reporter
from app.schemas.incident import (
    IncidentCreate,
    IncidentOut,
    IncidentStatus,
    Priority,
    ReporterIncidentProgress,
    ReporterTimelineEvent,
)
from app.services.email import EmailService, get_email_service, incident_setup_url
from app.services.reporters import find_or_create_reporter
from app.services.hospital_assignment import select_hospital
from app.services.timeline import add_event

router = APIRouter(prefix="/api/incidents", tags=["incidents"])
tracking_router = APIRouter(prefix="/api/me", tags=["reporter tracking"])
logger = logging.getLogger(__name__)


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


@router.post("", response_model=ReporterIncidentProgress, status_code=status.HTTP_201_CREATED)
def create_incident(
    payload: IncidentCreate,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
    email_service: EmailService = Depends(get_email_service),
) -> ReporterIncidentProgress:
    if current_user is not None and current_user.role != "REPORTER":
        raise HTTPException(status_code=403, detail="Reporter role required to submit an incident")
    reporter = find_or_create_reporter(db, payload, current_user)
    incident = Incident(
        id=next_incident_id(db),
        reporter_id=reporter.id,
        **payload.model_dump(exclude={"name", "phone", "email"}),
    )
    assigned_hospital = select_hospital(db, incident.latitude, incident.longitude)
    if assigned_hospital is not None:
        incident.hospital_id = assigned_hospital.id
        incident.hospital_status = "NOTIFIED"
    db.add(incident)
    add_event(db, incident, "ACCIDENT_REPORTED", f"Accident reported at {incident.location}")
    if assigned_hospital is not None:
        add_event(db, incident, "HOSPITAL_NOTIFIED", "Nearest active hospital notified")
    raw_claim_token: str | None = None
    now = utc_now()
    authenticated_owner = (
        current_user is not None
        and current_user.role == "REPORTER"
        and current_user.email == payload.email
        and reporter.user_id in (None, current_user.id)
    )
    if authenticated_owner:
        reporter.user_id = current_user.id
        claim_hash = hashlib.sha256(secrets.token_bytes(32)).hexdigest()
        claim = IncidentClaim(
            reporter_id=reporter.id,
            email=payload.email,
            token_hash=claim_hash,
            expires_at=now + timedelta(minutes=settings.reporter_claim_token_expire_minutes),
            claimed_at=now,
            user_id=current_user.id,
        )
        setup_url = incident_setup_url(None)
    else:
        raw_claim_token = secrets.token_urlsafe(32)
        claim = IncidentClaim(
            reporter_id=reporter.id,
            email=payload.email,
            token_hash=hashlib.sha256(raw_claim_token.encode()).hexdigest(),
            expires_at=now + timedelta(minutes=settings.reporter_claim_token_expire_minutes),
        )
        setup_url = incident_setup_url(raw_claim_token)
    claim.incident_id = incident.id
    db.add(claim)
    db.commit()
    saved_incident = get_incident(db, incident.id)
    try:
        email_service.send_incident_confirmation(
            recipient=payload.email,
            incident_id=saved_incident.id,
            status=saved_incident.status,
            setup_url=setup_url,
        )
    except Exception:
        # The report is already committed. Avoid logging the email body or claim URL.
        logger.warning("Incident confirmation email delivery failed for %s", saved_incident.id)
    return reporter_progress(saved_incident)


@router.get("", response_model=list[IncidentOut])
def list_incidents(
    status_filter: IncidentStatus | None = Query(default=None, alias="status"),
    priority: Priority | None = None,
    db: Session = Depends(get_db),
    _: User = Depends(require_police_or_admin),
) -> list[Incident]:
    query = select(Incident).options(selectinload(Incident.timeline)).order_by(Incident.created_at.desc())
    if status_filter is not None:
        query = query.where(Incident.status == status_filter)
    if priority is not None:
        query = query.where(Incident.priority == priority)
    return list(db.scalars(query).all())


@router.get("/{incident_id}", response_model=IncidentOut | ReporterIncidentProgress)
def read_incident(
    incident_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Incident | ReporterIncidentProgress:
    incident = get_incident(db, incident_id)
    if current_user.role in {"POLICE", "ADMIN"}:
        return incident
    if current_user.role != "REPORTER" or not _is_claimed_by(db, incident.id, current_user.id):
        # Avoid revealing whether another reporter's incident exists.
        raise HTTPException(status_code=404, detail=f"Incident {incident_id} not found")
    return reporter_progress(incident)


def _is_claimed_by(db: Session, incident_id: str, user_id: int) -> bool:
    return db.scalar(
        select(IncidentClaim.id).where(
            IncidentClaim.incident_id == incident_id,
            IncidentClaim.user_id == user_id,
            IncidentClaim.claimed_at.is_not(None),
        )
    ) is not None


def reporter_progress(incident: Incident) -> ReporterIncidentProgress:
    return ReporterIncidentProgress(
        incident_id=incident.id,
        location=incident.location,
        priority=incident.priority,
        status=incident.status,
        police_status=incident.police_status,
        ambulance_status=incident.ambulance_status,
        hospital_status=incident.hospital_status,
        traffic_status=incident.traffic_status,
        timeline=[ReporterTimelineEvent(timestamp=event.timestamp, event=event.event) for event in incident.timeline],
        created_at=incident.created_at,
        updated_at=incident.updated_at,
    )


@tracking_router.get("/incidents", response_model=list[ReporterIncidentProgress])
def list_my_incidents(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_reporter),
) -> list[ReporterIncidentProgress]:
    incidents = db.scalars(
        select(Incident)
        .join(IncidentClaim, IncidentClaim.incident_id == Incident.id)
        .options(selectinload(Incident.timeline))
        .where(
            IncidentClaim.user_id == current_user.id,
            IncidentClaim.claimed_at.is_not(None),
        )
        .order_by(Incident.created_at.desc())
    ).all()
    return [reporter_progress(incident) for incident in incidents]


@tracking_router.get("/incidents/{incident_id}", response_model=ReporterIncidentProgress)
def read_my_incident(
    incident_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_reporter),
) -> ReporterIncidentProgress:
    incident = db.scalar(
        select(Incident)
        .join(IncidentClaim, IncidentClaim.incident_id == Incident.id)
        .options(selectinload(Incident.timeline))
        .where(
            Incident.id == incident_id,
            IncidentClaim.user_id == current_user.id,
            IncidentClaim.claimed_at.is_not(None),
        )
    )
    if incident is None:
        raise HTTPException(status_code=404, detail=f"Incident {incident_id} not found")
    return reporter_progress(incident)
