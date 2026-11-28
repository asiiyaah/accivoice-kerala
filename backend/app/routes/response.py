from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.incident import Incident
from app.models.user import User
from app.routes.incidents import get_incident
from app.routes.dependencies import require_police
from app.schemas.incident import AmbulanceStatus, HospitalStatus, IncidentOut, PoliceStatus, TrafficStatus
from app.schemas.response import NearbyFacility, ResponseUpdate, StatusUpdate, VoiceUpdate
from app.services.location_service import find_nearby_facilities
from app.services.timeline import add_event

router = APIRouter(prefix="/api", tags=["emergency response"])
STATUS_FIELDS: dict[str, tuple[type, str]] = {
    "police_status": (PoliceStatus, "POLICE_STATUS_UPDATED"),
    "ambulance_status": (AmbulanceStatus, "AMBULANCE_STATUS_UPDATED"),
    "hospital_status": (HospitalStatus, "HOSPITAL_STATUS_UPDATED"),
    "traffic_status": (TrafficStatus, "TRAFFIC_STATUS_UPDATED"),
}


def apply_response_updates(
    db: Session,
    incident: Incident,
    updates: dict[str, Any],
    message: str | None = None,
    hospital_name: str | None = None,
) -> None:
    changed_police = False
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
        changed_police |= field == "police_status"
        detail = message or f"{field.replace('_status', '').capitalize()} status updated to {normalized}"
        if field == "hospital_status" and hospital_name:
            detail = f"{hospital_name}: {detail}"
        add_event(db, incident, event_name, detail)
    if changed_police and incident.police_status != "PENDING" and incident.status in {"REPORTED", "CONFIRMED"}:
        incident.status = "RESPONDING"
        add_event(db, incident, "INCIDENT_RESPONDING", "Emergency response is underway")
    db.commit()


@router.post("/incidents/{incident_id}/police", response_model=IncidentOut)
def update_police(incident_id: str, payload: StatusUpdate, db: Session = Depends(get_db), _: User = Depends(require_police)) -> Incident:
    incident = get_incident(db, incident_id)
    apply_response_updates(db, incident, {"police_status": payload.status}, payload.message)
    return get_incident(db, incident_id)


@router.post("/incidents/{incident_id}/ambulance", response_model=IncidentOut)
def update_ambulance(incident_id: str, payload: StatusUpdate, db: Session = Depends(get_db), _: User = Depends(require_police)) -> Incident:
    raise HTTPException(status_code=403, detail="Ambulance response is managed by the assigned hospital")


@router.post("/incidents/{incident_id}/hospital", response_model=IncidentOut)
def update_hospital(incident_id: str, payload: StatusUpdate, db: Session = Depends(get_db), _: User = Depends(require_police)) -> Incident:
    raise HTTPException(status_code=403, detail="Hospital response is managed by the assigned hospital")


@router.post("/incidents/{incident_id}/traffic", response_model=IncidentOut)
def update_traffic(incident_id: str, payload: StatusUpdate, db: Session = Depends(get_db), _: User = Depends(require_police)) -> Incident:
    incident = get_incident(db, incident_id)
    apply_response_updates(db, incident, {"traffic_status": payload.status}, payload.message)
    return get_incident(db, incident_id)


@router.patch("/incidents/{incident_id}/response", response_model=IncidentOut)
def update_response(incident_id: str, payload: ResponseUpdate, db: Session = Depends(get_db), _: User = Depends(require_police)) -> Incident:
    if payload.ambulance_status is not None or payload.hospital_status is not None:
        raise HTTPException(status_code=403, detail="Hospital and ambulance response is managed by the assigned hospital")
    incident = get_incident(db, incident_id)
    apply_response_updates(
        db, incident,
        {key: value for key, value in payload.model_dump().items() if key.endswith("_status")},
        payload.message, payload.hospital_name,
    )
    return get_incident(db, incident_id)


@router.post("/incidents/{incident_id}/voice-update", response_model=IncidentOut)
def voice_update(incident_id: str, payload: VoiceUpdate, db: Session = Depends(get_db), _: User = Depends(require_police)) -> Incident:
    if payload.ambulance_status is not None or payload.hospital_status is not None:
        raise HTTPException(status_code=403, detail="Hospital and ambulance response is managed by the assigned hospital")
    incident = get_incident(db, incident_id)
    updates = {key: value for key, value in payload.model_dump().items() if key.endswith("_status")}
    message = payload.message or payload.transcript or "Officer voice update received"
    before = {field: getattr(incident, field) for field in STATUS_FIELDS}
    apply_response_updates(db, incident, updates, message)
    if not any(getattr(incident, field) != old for field, old in before.items()) and payload.transcript:
        add_event(db, incident, "OFFICER_VOICE_UPDATE", payload.transcript)
        db.commit()
    return get_incident(db, incident_id)


@router.post("/incidents/{incident_id}/resolve", response_model=IncidentOut)
def resolve_incident(incident_id: str, db: Session = Depends(get_db), _: User = Depends(require_police)) -> Incident:
    incident = get_incident(db, incident_id)
    if incident.status != "RESOLVED":
        incident.status = "RESOLVED"
        add_event(db, incident, "INCIDENT_RESOLVED", "Incident resolved")
        db.commit()
    return get_incident(db, incident_id)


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
