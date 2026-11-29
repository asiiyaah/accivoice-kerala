"""Append-only record of administrative changes: who did what, when, and to what."""

from datetime import datetime

from sqlalchemy import JSON, DateTime, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base
from app.time_utils import utc_now


class AuditLog(Base):
    __tablename__ = "audit_log"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, index=True)
    # Actor is copied (not only referenced) so the record survives later account changes.
    actor_user_id: Mapped[int | None] = mapped_column(Integer, nullable=True, index=True)
    actor_email: Mapped[str] = mapped_column(String(320))
    actor_role: Mapped[str] = mapped_column(String(16))
    action: Mapped[str] = mapped_column(String(64), index=True)
    target_type: Mapped[str] = mapped_column(String(32))
    target_id: Mapped[str] = mapped_column(String(64))
    # District the change belongs to, so district admins can see their own history.
    district: Mapped[str | None] = mapped_column(String(8), nullable=True, index=True)
    # {"field": {"from": old, "to": new}} — secrets are recorded only as "changed".
    changes: Mapped[dict] = mapped_column(JSON, default=dict)
