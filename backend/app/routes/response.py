from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.incident import Incident
from app.models.user import User
from app.routes.incidents import assign_nearest_hospital, get_incident, notify_hospital, police_view
from app.routes.dependencies import require_police
from app.schemas.incident import AmbulanceStatus, HospitalStatus, IncidentOut, PoliceStatus, RejectReport, TrafficStatus
from app.schemas.response import NearbyFacility, ResponseUpdate, StatusUpdate, VoiceUpdate
from app.services.email import EmailService, get_email_service
from app.services.location_service import find_nearby_facilities
from app.services.timeline import add_event

router = APIRouter(prefix="/api", tags=["emergency response"])
STATUS_FIELDS: dict[str, tuple[type, str]] = {
    "police_status": (PoliceStatus, "POLICE_STATUS_UPDATED"),
    "ambulance_status": (AmbulanceStatus, "AMBULANCE_STATUS_UPDATED"),
    "hospital_status": (HospitalStatus, "HOSPITAL_STATUS_UPDATED"),
    "traffic_status": (TrafficStatus, "TRAFFIC_STATUS_UPDATED"),
}


REJECT_LABELS = {"FALSE_REPORT": "false report", "DUPLICATE": "duplicate report", "OTHER": "closed"}


def ensure_open(incident: Incident) -> None:
    if incident.verification_status == "REJECTED":
        raise HTTPException(status_code=409, detail="This report was rejected by police")


def mark_verified(db: Session, incident: Incident, actor: User | None, message: str = "Report verified by police") -> None:
    """Police-first flow: a report becomes VERIFIED once police confirm it (or act on it)."""
    if incident.verification_status == "PENDING":
        incident.verification_status = "VERIFIED"
        add_event(db, incident, "POLICE_VERIFIED", message, actor=actor)


def apply_response_updates(
    db: Session,
    incident: Incident,
    updates: dict[str, Any],
    message: str | None = None,
    hospital_name: str | None = None,
    actor: User | None = None,
) -> None:
    ensure_open(incident)
    changed_police = False
    changed_any = False
    for field, value in updates.items():
        if value is None:
            continue
        enum_type, event_name = STATUS_FIELDS[field]
        try:
            if value not in enum_type.__args__:
                raise ValueError(value)
            normalized = value
        except ValueError as exc:
            allowed = ", ".join(enum_type.__args__)
            raise HTTPException(status_code=422, detail=f"Invalid {field}: {value}. Allowed values: {allowed}") from exc
        old_value = getattr(incident, field)
        if normalized == old_value:
            continue
        setattr(incident, field, normalized)
        changed_any = True
        changed_police |= field == "police_status"
        detail = message or f"{field.replace('_status', '').capitalize()} status updated to {normalized}"
        if field == "hospital_status" and hospital_name:
            detail = f"{hospital_name}: {detail}"
        add_event(db, incident, event_name, detail)
    if changed_any:
        # Acting on a report (dispatching officers, diverting traffic) confirms it.
        mark_verified(db, incident, actor, "Report verified by police (response started)")
    if changed_police and incident.police_status != "PENDING" and incident.status in {"REPORTED", "CONFIRMED"}:
        incident.status = "RESPONDING"
        add_event(db, incident, "INCIDENT_RESPONDING", "Emergency response is underway")
    db.commit()


@router.post("/incidents/{incident_id}/police", response_model=IncidentOut)
def update_police(incident_id: str, payload: StatusUpdate, db: Session = Depends(get_db), user: User = Depends(require_police)) -> Incident:
    incident = get_incident(db, incident_id)
    apply_response_updates(db, incident, {"police_status": payload.status}, payload.message, actor=user)
    return police_view(db, [get_incident(db, incident_id)])[0]


@router.post("/incidents/{incident_id}/ambulance", response_model=IncidentOut)
def update_ambulance(incident_id: str, payload: StatusUpdate, db: Session = Depends(get_db), _: User = Depends(require_police)) -> Incident:
    raise HTTPException(status_code=403, detail="Ambulance response is managed by the assigned hospital")


@router.post("/incidents/{incident_id}/hospital", response_model=IncidentOut)
def update_hospital(incident_id: str, payload: StatusUpdate, db: Session = Depends(get_db), _: User = Depends(require_police)) -> Incident:
    raise HTTPException(status_code=403, detail="Hospital response is managed by the assigned hospital")


@router.post("/incidents/{incident_id}/traffic", response_model=IncidentOut)
def update_traffic(incident_id: str, payload: StatusUpdate, db: Session = Depends(get_db), user: User = Depends(require_police)) -> Incident:
    incident = get_incident(db, incident_id)
    apply_response_updates(db, incident, {"traffic_status": payload.status}, payload.message, actor=user)
    return police_view(db, [get_incident(db, incident_id)])[0]


@router.patch("/incidents/{incident_id}/response", response_model=IncidentOut)
def update_response(incident_id: str, payload: ResponseUpdate, db: Session = Depends(get_db), user: User = Depends(require_police)) -> Incident:
    if payload.ambulance_status is not None or payload.hospital_status is not None:
        raise HTTPException(status_code=403, detail="Hospital and ambulance response is managed by the assigned hospital")
    incident = get_incident(db, incident_id)
    apply_response_updates(
        db, incident,
        {key: value for key, value in payload.model_dump().items() if key.endswith("_status")},
        payload.message, payload.hospital_name, actor=user,
    )
    return police_view(db, [get_incident(db, incident_id)])[0]


@router.post("/incidents/{incident_id}/voice-update", response_model=IncidentOut)
def voice_update(incident_id: str, payload: VoiceUpdate, db: Session = Depends(get_db), user: User = Depends(require_police)) -> Incident:
    if payload.ambulance_status is not None or payload.hospital_status is not None:
        raise HTTPException(status_code=403, detail="Hospital and ambulance response is managed by the assigned hospital")
    incident = get_incident(db, incident_id)
    updates = {key: value for key, value in payload.model_dump().items() if key.endswith("_status")}
    message = payload.message or payload.transcript or "Officer voice update received"
    before = {field: getattr(incident, field) for field in STATUS_FIELDS}
    apply_response_updates(db, incident, updates, message, actor=user)
    if not any(getattr(incident, field) != old for field, old in before.items()) and payload.transcript:
        add_event(db, incident, "OFFICER_VOICE_UPDATE", payload.transcript)
        db.commit()
    return police_view(db, [get_incident(db, incident_id)])[0]


@router.post("/incidents/{incident_id}/verify", response_model=IncidentOut)
def verify_report(incident_id: str, db: Session = Depends(get_db), user: User = Depends(require_police)) -> Incident:
    """Police confirm the report is genuine."""
    incident = get_incident(db, incident_id)
    ensure_open(incident)
    mark_verified(db, incident, user)
    db.commit()
    return police_view(db, [get_incident(db, incident_id)])[0]


@router.post("/incidents/{incident_id}/reject", response_model=IncidentOut)
def reject_report(
    incident_id: str, payload: RejectReport, db: Session = Depends(get_db), user: User = Depends(require_police)
) -> Incident:
    """Close a false or duplicate report; any hospital pre-alert is withdrawn."""
    incident = get_incident(db, incident_id)
    if incident.verification_status == "REJECTED":
        return police_view(db, [incident])[0]
    if incident.verification_status == "VERIFIED":
        raise HTTPException(status_code=409, detail="A verified report can't be rejected; resolve it instead")
    incident.verification_status = "REJECTED"
    label = REJECT_LABELS[payload.reason]
    note = f" — {payload.note.strip()}" if payload.note and payload.note.strip() else ""
    add_event(db, incident, "REPORT_REJECTED", f"Report closed by police: {label}{note}", actor=user)
    if incident.hospital_id is not None and incident.hospital_status in {"NOTIFIED", "ACCEPTED", "PENDING"}:
        incident.hospital_status = "WITHDRAWN"
        add_event(db, incident, "HOSPITAL_WITHDRAWN", "Hospital alert withdrawn by police", actor=user)
    if incident.status != "RESOLVED":
        incident.status = "RESOLVED"
    db.commit()
    return police_view(db, [get_incident(db, incident_id)])[0]


@router.post("/incidents/{incident_id}/request-hospital", response_model=IncidentOut)
def request_hospital(
    incident_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(require_police),
    email_service: EmailService = Depends(get_email_service),
) -> Incident:
    """Police ask for the nearest hospital (a report without injury that turns out to need one)."""
    incident = get_incident(db, incident_id)
    ensure_open(incident)
    if incident.hospital_status in {"NOTIFIED", "ACCEPTED"}:
        raise HTTPException(status_code=409, detail="A hospital is already handling this incident")
    mark_verified(db, incident, user)
    candidate = assign_nearest_hospital(db, incident, "Nearest hospital notified at police request", actor=user)
    if candidate is None:
        db.commit()
        raise HTTPException(status_code=409, detail="No active hospital with a known location is available")
    notify_hospital(email_service, incident, candidate)
    return police_view(db, [get_incident(db, incident_id)])[0]


@router.post("/incidents/{incident_id}/resolve", response_model=IncidentOut)
def resolve_incident(incident_id: str, db: Session = Depends(get_db), user: User = Depends(require_police)) -> Incident:
    incident = get_incident(db, incident_id)
    ensure_open(incident)
    if incident.status != "RESOLVED":
        # Closing a report is itself a police decision about it.
        mark_verified(db, incident, user)
        incident.status = "RESOLVED"
        # Minor accidents (no injury, road clear) are often closed without sending officers.
        message = "Incident resolved" if incident.police_status != "PENDING" else "Incident resolved — closed without police attendance"
        add_event(db, incident, "INCIDENT_RESOLVED", message, actor=user)
        db.commit()
    return police_view(db, [get_incident(db, incident_id)])[0]


@router.get("/facilities/nearby", response_model=list[NearbyFacility])
def nearby_facilities(
    latitude: float = Query(ge=-90, le=90), longitude: float = Query(ge=-180, le=180),
    radius_km: float = Query(default=25, gt=0, le=500),
    facility_type: str | None = Query(default=None, alias="type", pattern="^(hospital|police|ambulance)$"),
) -> list[dict[str, Any]]:
    try:
        return find_nearby_facilities(latitude, longitude, radius_km, facility_type)
    except (OSError, ValueError) as exc:
        raise HTTPException(status_code=500, detail="Emergency facility data is unavailable") from exc
