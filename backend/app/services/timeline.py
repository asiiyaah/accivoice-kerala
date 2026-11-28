from sqlalchemy.orm import Session

from app.models.incident import Incident, IncidentEvent


def add_event(db: Session, incident: Incident, event: str, message: str) -> None:
    incident.timeline.append(IncidentEvent(event=event, message=message))
