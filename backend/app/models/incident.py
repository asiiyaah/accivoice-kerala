"""Incident and timeline persistence models."""

from datetime import datetime

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.time_utils import utc_now


class Incident(Base):
    __tablename__ = "incidents"

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    transcript: Mapped[str] = mapped_column(Text, default="")
    location: Mapped[str] = mapped_column(String(255))
    latitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    longitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    # Where the pin came from: GPS from the witness's phone (with accuracy) or the centre of
    # the place they named. Lets responders judge how exact the position is.
    location_source: Mapped[str | None] = mapped_column(String(8), nullable=True)
    location_accuracy_m: Mapped[int | None] = mapped_column(Integer, nullable=True)
    vehicles: Mapped[list[str]] = mapped_column(JSON, default=list)
    # Optional reporter-supplied per-vehicle details. Kept separate from the
    # legacy vehicle-type list so old clients and consumers remain compatible.
    vehicle_details: Mapped[list[dict[str, str | None]]] = mapped_column(JSON, default=list)
    injury_reported: Mapped[bool] = mapped_column(Boolean, default=False)
    road_blocked: Mapped[bool] = mapped_column(Boolean, default=False)
    priority: Mapped[str] = mapped_column(String(16), default="MEDIUM", index=True)
    status: Mapped[str] = mapped_column(String(24), default="REPORTED", index=True)
    police_status: Mapped[str] = mapped_column(String(24), default="PENDING")
    ambulance_status: Mapped[str] = mapped_column(String(24), default="NOT_REQUIRED")
    hospital_status: Mapped[str] = mapped_column(String(24), default="PENDING")
    traffic_status: Mapped[str] = mapped_column(String(24), default="NORMAL")
    # Police verify every report first. PENDING → VERIFIED (or REJECTED: false/duplicate).
    # Injury reports pre-alert the nearest hospital while still PENDING.
    verification_status: Mapped[str] = mapped_column(String(16), default="PENDING", server_default="PENDING", index=True)
    hospital_id: Mapped[int | None] = mapped_column(ForeignKey("hospitals.id"), nullable=True, index=True)
    # District where the accident happened (nearest district HQ to the coordinates).
    # For district-scoped viewing and reporting only — never for routing.
    district: Mapped[str | None] = mapped_column(String(8), nullable=True, index=True)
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
