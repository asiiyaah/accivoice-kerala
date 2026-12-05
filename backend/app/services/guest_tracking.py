"""Issue and validate short-lived guest tracking credentials."""

import hashlib
import secrets
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models.guest_tracking_credential import GuestTrackingCredential
from app.models.incident import Incident
from app.schemas.incident import GuestIncidentTracking, GuestTrackingTimelineEvent
from app.time_utils import utc_now

GUEST_TRACKING_LIFETIME = timedelta(days=30)

PUBLIC_TIMELINE_EVENTS = {
    "ACCIDENT_REPORTED": ("REPORTED", "Incident report received"),
    "INCIDENT_RESPONDING": ("RESPONDING", "Emergency response is underway"),
    "INCIDENT_RESOLVED": ("RESOLVED", "Incident marked resolved"),
    "POLICE_STATUS_UPDATED": ("POLICE_UPDATED", "Police response status updated"),
    "TRAFFIC_STATUS_UPDATED": ("TRAFFIC_UPDATED", "Traffic response status updated"),
    "AMBULANCE_REQUESTED": ("AMBULANCE_REQUESTED", "Hospital requested an ambulance"),
    "AMBULANCE_DISPATCHED": ("AMBULANCE_DISPATCHED", "Ambulance dispatched"),
    "AMBULANCE_EN_ROUTE": ("AMBULANCE_EN_ROUTE", "Ambulance is en route"),
    "AMBULANCE_ARRIVED": ("AMBULANCE_ARRIVED", "Ambulance arrived"),
    "AMBULANCE_TRANSPORTING": ("AMBULANCE_TRANSPORTING", "Patient is being taken to hospital"),
    "AMBULANCE_AT_HOSPITAL": ("AMBULANCE_AT_HOSPITAL", "Patient handed over at the hospital"),
    "AMBULANCE_STATUS_UPDATED": ("AMBULANCE_UPDATED", "Ambulance response status updated"),
    "HOSPITAL_ASSIGNED": ("HOSPITAL_ASSIGNED", "A hospital was assigned"),
    "HOSPITAL_NOTIFIED": ("HOSPITAL_NOTIFIED", "The assigned hospital was notified"),
    "HOSPITAL_ACCEPTED": ("HOSPITAL_ACCEPTED", "The assigned hospital accepted the incident"),
    "HOSPITAL_DECLINED": ("HOSPITAL_DECLINED", "The assigned hospital declined the incident"),
    "HOSPITAL_REASSIGNED": ("HOSPITAL_REASSIGNED", "The incident was reassigned to another hospital"),
    "HOSPITAL_REASSIGNMENT_PENDING": ("HOSPITAL_REASSIGNMENT_PENDING", "Finding another available hospital"),
    "HOSPITAL_STATUS_UPDATED": ("HOSPITAL_UPDATED", "Hospital response status updated"),
    "POLICE_VERIFIED": ("POLICE_VERIFIED", "Police verified the report"),
    "REPORT_REJECTED": ("CLOSED", "Report closed by police"),
    "HOSPITAL_WITHDRAWN": ("HOSPITAL_WITHDRAWN", "Hospital alert withdrawn by police"),
}


def hash_tracking_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def issue_tracking_token(db: Session, incident_id: str) -> str:
    token = secrets.token_urlsafe(32)
    now = utc_now()
    db.add(GuestTrackingCredential(
        incident_id=incident_id,
        token_hash=hash_tracking_token(token),
        expires_at=now + GUEST_TRACKING_LIFETIME,
    ))
    return token


def get_guest_tracking_response(
    db: Session,
    incident_id: str,
    token: str | None,
) -> GuestIncidentTracking | None:
    if not token or len(token) > 256:
        return None
    now = utc_now()
    credential = db.scalar(select(GuestTrackingCredential).where(
        GuestTrackingCredential.incident_id == incident_id,
        GuestTrackingCredential.token_hash == hash_tracking_token(token),
        GuestTrackingCredential.expires_at > now,
    ))
    if credential is None:
        return None

    incident = db.scalar(
        select(Incident)
        .options(selectinload(Incident.timeline), selectinload(Incident.hospital))
        .where(Incident.id == incident_id)
    )
    if incident is None:
        return None

    timeline = [
        GuestTrackingTimelineEvent(timestamp=event.timestamp, event=public[0], message=public[1])
        for event in incident.timeline
        if (public := PUBLIC_TIMELINE_EVENTS.get(event.event)) is not None
    ]
    return GuestIncidentTracking(
        incident_id=incident.id,
        location=incident.location,
        priority=incident.priority,
        status=incident.status,
        police_status=incident.police_status,
        ambulance_status=incident.ambulance_status,
        hospital_status=incident.hospital_status,
        traffic_status=incident.traffic_status,
        verification_status=incident.verification_status,
        assigned_hospital_name=(
            incident.hospital.name
            if incident.hospital is not None and incident.hospital_status == "ACCEPTED"
            else None
        ),
        created_at=incident.created_at,
        updated_at=incident.updated_at,
        timeline=timeline,
    )
