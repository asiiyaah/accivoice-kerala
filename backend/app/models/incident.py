"""Incident and timeline persistence models."""

from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def utc_now() -> datetime:
    # SQLite drops timezone metadata; store UTC-naive values for stable JSON output.
    return datetime.now(timezone.utc).replace(tzinfo=None)


class Incident(Base):
    __tablename__ = "incidents"

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    transcript: Mapped[str] = mapped_column(Text, default="")
    location: Mapped[str] = mapped_column(String(255))
    latitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    longitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    vehicles: Mapped[list[str]] = mapped_column(JSON, default=list)
    injury_reported: Mapped[bool] = mapped_column(Boolean, default=False)
    road_blocked: Mapped[bool] = mapped_column(Boolean, default=False)
    priority: Mapped[str] = mapped_column(String(16), default="MEDIUM", index=True)
    status: Mapped[str] = mapped_column(String(24), default="REPORTED", index=True)
    police_status: Mapped[str] = mapped_column(String(24), default="PENDING")
    ambulance_status: Mapped[str] = mapped_column(String(24), default="NOT_REQUIRED")
    hospital_status: Mapped[str] = mapped_column(String(24), default="PENDING")
    traffic_status: Mapped[str] = mapped_column(String(24), default="NORMAL")
    hospital_id: Mapped[int | None] = mapped_column(ForeignKey("hospitals.id"), nullable=True, index=True)
    reporter_id: Mapped[int | None] = mapped_column(ForeignKey("reporters.id"), nullable=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)
    timeline: Mapped[list["IncidentEvent"]] = relationship(
        back_populates="incident", cascade="all, delete-orphan", order_by="IncidentEvent.timestamp"
    )
    hospital: Mapped["Hospital | None"] = relationship(back_populates="incidents")


class IncidentEvent(Base):
    __tablename__ = "incident_events"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    incident_id: Mapped[str] = mapped_column(ForeignKey("incidents.id", ondelete="CASCADE"), index=True)
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    event: Mapped[str] = mapped_column(String(64))
    message: Mapped[str] = mapped_column(Text)
    actor_role: Mapped[str | None] = mapped_column(String(16), nullable=True)
    actor_id: Mapped[int | None] = mapped_column(nullable=True)
    incident: Mapped[Incident] = relationship(back_populates="timeline")
