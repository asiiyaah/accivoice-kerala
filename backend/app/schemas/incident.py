import re
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

Priority = Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"]
IncidentStatus = Literal["REPORTED", "CONFIRMED", "RESPONDING", "RESOLVED"]
PoliceStatus = Literal["PENDING", "DISPATCHED", "ARRIVED"]
AmbulanceStatus = Literal["NOT_REQUIRED", "REQUESTED", "DISPATCHED", "EN_ROUTE", "ARRIVED"]
HospitalStatus = Literal["PENDING", "NOT_REQUIRED", "NOTIFIED", "ACCEPTED", "DECLINED"]
TrafficStatus = Literal["NORMAL", "BLOCKED", "DIVERSION_INITIATED"]


class IncidentCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=128)
    phone: str = Field(min_length=7, max_length=32)
    email: str = Field(min_length=6, max_length=320)
    transcript: str = ""
    location: str = Field(min_length=1, max_length=255)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    vehicles: list[str] = Field(default_factory=list)
    injury_reported: bool = False
    road_blocked: bool = False
    priority: Priority = "MEDIUM"

    @field_validator("name")
    @classmethod
    def normalize_name(cls, value: str) -> str:
        name = value.strip()
        if not name:
            raise ValueError("Name cannot be blank")
        return name

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, value: str) -> str:
        phone = value.strip()
        if not re.fullmatch(r"\+?[0-9][0-9\s().-]{5,29}", phone):
            raise ValueError("A valid phone number is required")
        digits = re.sub(r"\D", "", phone)
        if not 7 <= len(digits) <= 20:
            raise ValueError("A valid phone number is required")
        return ("+" if phone.startswith("+") else "") + digits

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        email = value.strip().lower()
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
            raise ValueError("A valid email address is required")
        return email


class IncidentEventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    timestamp: datetime
    event: str
    message: str


class IncidentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    transcript: str
    location: str
    latitude: float | None
    longitude: float | None
    vehicles: list[str]
    injury_reported: bool
    road_blocked: bool
    priority: Priority
    status: IncidentStatus
    police_status: PoliceStatus
    ambulance_status: AmbulanceStatus
    hospital_status: HospitalStatus
    traffic_status: TrafficStatus
    created_at: datetime
    updated_at: datetime
    timeline: list[IncidentEventOut]


class ReporterTimelineEvent(BaseModel):
    timestamp: datetime
    event: str


class ReporterHospitalSummary(BaseModel):
    id: int
    name: str
    address: str
    latitude: float
    longitude: float
    distance_km: float


class ReporterIncidentProgress(BaseModel):
    incident_id: str
    location: str
    priority: Priority
    status: IncidentStatus
    police_status: PoliceStatus
    ambulance_status: AmbulanceStatus
    hospital_status: HospitalStatus
    hospital: ReporterHospitalSummary | None = None
    traffic_status: TrafficStatus
    timeline: list[ReporterTimelineEvent]
    created_at: datetime
    updated_at: datetime


class GuestTrackingTimelineEvent(BaseModel):
    timestamp: datetime
    event: str
    message: str


class GuestIncidentTracking(BaseModel):
    incident_id: str
    location: str
    priority: Priority
    status: IncidentStatus
    police_status: PoliceStatus
    ambulance_status: AmbulanceStatus
    hospital_status: HospitalStatus
    traffic_status: TrafficStatus
    assigned_hospital_name: str | None
    created_at: datetime
    updated_at: datetime
    timeline: list[GuestTrackingTimelineEvent]
