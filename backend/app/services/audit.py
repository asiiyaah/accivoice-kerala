"""Write audit-log entries for administrative changes."""

from typing import Any

from sqlalchemy.orm import Session

from app.models.audit_log import AuditLog
from app.models.user import User

SECRET_FIELDS = {"password", "password_hash"}


def diff(before: dict[str, Any], after: dict[str, Any]) -> dict[str, Any]:
    """{"field": {"from": old, "to": new}} for changed fields; secrets only as "changed"."""
    changes: dict[str, Any] = {}
    for key in sorted(set(before) | set(after)):
        old, new = before.get(key), after.get(key)
        if old == new:
            continue
        changes[key] = "changed" if key in SECRET_FIELDS else {"from": old, "to": new}
    return changes


def snapshot(obj: Any, fields: tuple[str, ...]) -> dict[str, Any]:
    return {field: getattr(obj, field) for field in fields}


def record(
    db: Session,
    actor: User,
    action: str,
    target_type: str,
    target_id: Any,
    district: str | None,
    changes: dict[str, Any] | None = None,
) -> None:
    """Add an entry to the current transaction (committed with the change it describes)."""
    db.add(
        AuditLog(
            actor_user_id=actor.id,
            actor_email=actor.email,
            actor_role=actor.role,
            action=action,
            target_type=target_type,
            target_id=str(target_id),
            district=district,
            changes=changes or {},
        )
    )
