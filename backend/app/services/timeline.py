from sqlalchemy.orm import Session

from app.models.incident import Incident, IncidentEvent
from app.models.user import User


def add_event(
    db: Session,
    incident: Incident,
    event: str,
    message: str,
    actor: User | None = None,
) -> None:
    incident.timeline.append(IncidentEvent(
        event=event,
        message=message,
        actor_role=actor.role if actor else None,
        actor_id=actor.id if actor else None,
    ))
