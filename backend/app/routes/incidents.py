import hashlib
import logging
import secrets
from datetime import timedelta
from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from sqlalchemy import select, text
from sqlalchemy.orm import Session, selectinload

from app.config import settings
from app.database import get_db
from app.models.incident import Incident, utc_now
from app.models.incident_claim import IncidentClaim
from app.models.hospital import Hospital
from app.models.reporter import Reporter
from app.models.user import User
from app.routes.dependencies import admin_district, get_current_user, get_optional_user, require_incident_viewer, require_reporter
from app.services.districts import district_for
from app.schemas.incident import (
    WitnessContact,
    IncidentCreate,
    IncidentOut,
    PoliceIncidentOut,
    IncidentStatus,
    Priority,
    GuestIncidentTracking,
    ReporterHospitalSummary,
    ReporterIncidentProgress,
    ReporterTimelineEvent,
)
from app.services.email import EmailService, get_email_service, guest_tracking_url, incident_setup_url
from app.services.guest_tracking import get_guest_tracking_response, issue_tracking_token
from app.services.reporters import find_or_create_reporter
from app.services.hospital_service import distance_km, find_nearest_hospital
from app.services.timeline import add_event

router = APIRouter(prefix="/api/incidents", tags=["incidents"])
tracking_router = APIRouter(prefix="/api/me", tags=["reporter tracking"])
logger = logging.getLogger(__name__)


def get_incident(db: Session, incident_id: str) -> Incident:
    incident = db.scalar(
        select(Incident)
        .options(selectinload(Incident.timeline), selectinload(Incident.hospital))
        .where(Incident.id == incident_id)
    )
    if incident is None:
        raise HTTPException(status_code=404, detail=f"Incident {incident_id} not found")
    return incident


def next_incident_id(db: Session) -> str:
    """Reserve an incident number from PostgreSQL's incident ID sequence."""
    number = db.scalar(text("SELECT nextval('incident_id_seq')"))
    if number is None:
        raise RuntimeError("Could not reserve an incident ID")
    return f"ACC-{number:04d}"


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
    # Administrative district of the accident site (viewing/reporting only, not routing).
    incident.district = district_for(incident.latitude, incident.longitude)
    db.add(incident)
    # PostgreSQL checks foreign keys immediately; persist the parent before
    # adding incident-scoped claim and guest-tracking credentials below.
    db.flush()
    add_event(db, incident, "ACCIDENT_REPORTED", f"Accident reported at {incident.location}")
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
        raw_tracking_token = None
    else:
        raw_claim_token = secrets.token_urlsafe(32)
        claim = IncidentClaim(
            reporter_id=reporter.id,
            email=payload.email,
            token_hash=hashlib.sha256(raw_claim_token.encode()).hexdigest(),
            expires_at=now + timedelta(minutes=settings.reporter_claim_token_expire_minutes),
        )
        setup_url = incident_setup_url(raw_claim_token)
        raw_tracking_token = issue_tracking_token(db, incident.id)
    claim.incident_id = incident.id
    db.add(claim)
    incident_id = incident.id
    db.commit()

    # Police-first: every report waits for police verification. Only an injury report
    # pre-alerts the nearest hospital straight away (marked unverified) so medical help
    # never waits on paperwork; police can withdraw it if the report is false.
    progress = reporter_progress(incident)
    nearest_hospital = None
    if incident.injury_reported:
        try:
            nearest_hospital = assign_nearest_hospital(
                db, incident, "Hospital pre-alerted — injury reported, police verifying"
            )
        except Exception:
            db.rollback()
            logger.warning("Nearby hospital assignment failed for incident %s", incident_id)
    else:
        incident.hospital_status = "NOT_REQUIRED"
        db.commit()
        progress.hospital_status = "NOT_REQUIRED"

    if nearest_hospital is not None:
        # A pre-alert means the hospital has been contacted, not that it has
        # accepted the incident. Keep its identity private in reporter progress
        # until the hospital accepts; a later progress fetch will include it.
        progress.hospital_status = "NOTIFIED"
        progress.updated_at = incident.updated_at
        progress.timeline.extend(
            ReporterTimelineEvent(timestamp=event.timestamp, event=event.event)
            for event in incident.timeline[-2:]
        )
        notify_hospital(email_service, incident, nearest_hospital)

    try:
        email_service.send_incident_confirmation(
            recipient=payload.email,
            incident_id=incident_id,
            status="REPORTED",
            setup_url=setup_url,
            tracking_url=(
                guest_tracking_url(incident_id, raw_tracking_token)
                if raw_tracking_token is not None else None
            ),
        )
    except Exception:
        # The report is already committed. Avoid logging the email body or claim URL.
        logger.warning("Incident confirmation email delivery failed for %s", incident_id)
    return progress


def assign_nearest_hospital(db: Session, incident: Incident, notice: str, actor: User | None = None):
    """Assign and notify the nearest active hospital; returns the candidate or None. Commits."""
    candidate = find_nearest_hospital(db, incident.latitude, incident.longitude)
    if candidate is None:
        return None
    hospital = candidate.hospital
    incident.hospital_id = hospital.id
    incident.hospital_status = "NOTIFIED"
    add_event(db, incident, "HOSPITAL_ASSIGNED", f"Incident assigned to {hospital.name}", actor=actor)
    add_event(db, incident, "HOSPITAL_NOTIFIED", notice, actor=actor)
    db.commit()
    return candidate


def notify_hospital(email_service: EmailService, incident: Incident, candidate) -> None:
    """Best-effort email to the assigned hospital (after the assignment is committed)."""
    hospital = candidate.hospital
    if not hospital.email:
        logger.warning("Assigned hospital has no notification email for incident %s", incident.id)
        return
    try:
        email_service.send_hospital_assignment(
            recipient=hospital.email,
            incident_id=incident.id,
            location=incident.location,
            priority=incident.priority,
            distance_km=candidate.distance_km,
        )
    except Exception:
        logger.warning("Hospital assignment email delivery failed for incident %s", incident.id)


def police_view(db: Session, incidents: list[Incident]) -> list[PoliceIncidentOut]:
    """Incidents as police see them: with the witness's name and phone for a call-back.
    Hospitals and admins never get these fields."""
    ids = {i.reporter_id for i in incidents if i.reporter_id is not None}
    reporters = {r.id: r for r in db.scalars(select(Reporter).where(Reporter.id.in_(ids)))} if ids else {}
    out = []
    for incident in incidents:
        view = PoliceIncidentOut.model_validate(incident)
        reporter = reporters.get(incident.reporter_id)
        if reporter is not None:
            view.witness = WitnessContact(name=reporter.name, phone=reporter.phone)
        out.append(view)
    return out


def view_for(db: Session, user: User, incident: Incident) -> IncidentOut | PoliceIncidentOut:
    return police_view(db, [incident])[0] if user.role == "POLICE" else IncidentOut.model_validate(incident)


@router.get("", response_model=None)
def list_incidents(
    status_filter: IncidentStatus | None = Query(default=None, alias="status"),
    priority: Priority | None = None,
    district: str | None = Query(default=None, max_length=8),
    db: Session = Depends(get_db),
    viewer: User = Depends(require_incident_viewer),
) -> list[IncidentOut] | list[PoliceIncidentOut]:
    query = select(Incident).options(selectinload(Incident.timeline)).order_by(Incident.created_at.desc())
    # District admins only ever see their own district; others may filter by district.
    scope = admin_district(viewer) or (district.upper() if district else None)
    if scope is not None:
        query = query.where(Incident.district == scope)
    if status_filter is not None:
        query = query.where(Incident.status == status_filter)
    if priority is not None:
        query = query.where(Incident.priority == priority)
    incidents = list(db.scalars(query).all())
    return police_view(db, incidents) if viewer.role == "POLICE" else [IncidentOut.model_validate(i) for i in incidents]


@router.get("/{incident_id}", response_model=PoliceIncidentOut | IncidentOut | ReporterIncidentProgress)
def read_incident(
    incident_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Incident | PoliceIncidentOut | ReporterIncidentProgress:
    incident = get_incident(db, incident_id)
    if current_user.role in {"POLICE", "ADMIN"}:
        return view_for(db, current_user, incident)
    if current_user.role == "DISTRICT_ADMIN" and current_user.district and incident.district == current_user.district:
        return IncidentOut.model_validate(incident)
    if current_user.role != "REPORTER" or not _is_claimed_by(db, incident.id, current_user.id):
        # Avoid revealing whether another reporter's incident exists.
        raise HTTPException(status_code=404, detail=f"Incident {incident_id} not found")
    return reporter_progress(incident)


@router.get("/{incident_id}/guest-tracking", response_model=GuestIncidentTracking)
def read_guest_tracking(
    incident_id: str,
    x_guest_tracking_token: str | None = Header(default=None, alias="X-Guest-Tracking-Token"),
    db: Session = Depends(get_db),
) -> GuestIncidentTracking:
    progress = get_guest_tracking_response(db, incident_id, x_guest_tracking_token)
    if progress is None:
        # Keep missing, invalid, expired, and wrong-incident credentials indistinguishable.
        raise HTTPException(status_code=404, detail="Guest tracking access is invalid or unavailable")
    return progress


def _is_claimed_by(db: Session, incident_id: str, user_id: int) -> bool:
    return db.scalar(
        select(IncidentClaim.id).where(
            IncidentClaim.incident_id == incident_id,
            IncidentClaim.user_id == user_id,
            IncidentClaim.claimed_at.is_not(None),
        )
    ) is not None


def reporter_progress(incident: Incident) -> ReporterIncidentProgress:
    hospital_summary = None
    hospital = incident.hospital
    if incident.hospital_status == "ACCEPTED" and (
        hospital is not None
        and incident.latitude is not None
        and incident.longitude is not None
        and hospital.latitude is not None
        and hospital.longitude is not None
    ):
        hospital_summary = _hospital_summary(
            hospital,
            distance_km(incident.latitude, incident.longitude, hospital.latitude, hospital.longitude),
        )
    return ReporterIncidentProgress(
        incident_id=incident.id,
        location=incident.location,
        priority=incident.priority,
        status=incident.status,
        police_status=incident.police_status,
        ambulance_status=incident.ambulance_status,
        hospital_status=incident.hospital_status,
        hospital=hospital_summary,
        traffic_status=incident.traffic_status,
        verification_status=incident.verification_status,
        timeline=[ReporterTimelineEvent(timestamp=event.timestamp, event=event.event) for event in incident.timeline],
        created_at=incident.created_at,
        updated_at=incident.updated_at,
    )


def _hospital_summary(hospital: Hospital, distance: float) -> ReporterHospitalSummary:
    return ReporterHospitalSummary(
        id=hospital.id,
        name=hospital.name,
        address=hospital.address,
        latitude=hospital.latitude,
        longitude=hospital.longitude,
        distance_km=round(distance, 2),
    )


@tracking_router.get("/incidents", response_model=list[ReporterIncidentProgress])
def list_my_incidents(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_reporter),
) -> list[ReporterIncidentProgress]:
    incidents = db.scalars(
        select(Incident)
        .join(IncidentClaim, IncidentClaim.incident_id == Incident.id)
        .options(selectinload(Incident.timeline), selectinload(Incident.hospital))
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
        .options(selectinload(Incident.timeline), selectinload(Incident.hospital))
        .where(
            Incident.id == incident_id,
            IncidentClaim.user_id == current_user.id,
            IncidentClaim.claimed_at.is_not(None),
        )
    )
    if incident is None:
        raise HTTPException(status_code=404, detail=f"Incident {incident_id} not found")
    return reporter_progress(incident)
