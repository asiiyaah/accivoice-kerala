import re
from datetime import datetime
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, field_validator, model_validator
from app.time_utils import as_utc

Priority = Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"]
IncidentStatus = Literal["REPORTED", "CONFIRMED", "RESPONDING", "RESOLVED"]
PoliceStatus = Literal["PENDING", "DISPATCHED", "ARRIVED"]
# ARRIVED = at the scene; TRANSPORTING = patient on board to the hospital; AT_HOSPITAL = handed over.
AmbulanceStatus = Literal["NOT_REQUIRED", "REQUESTED", "DISPATCHED", "EN_ROUTE", "ARRIVED", "TRANSPORTING", "AT_HOSPITAL"]
HospitalStatus = Literal["PENDING", "NOT_REQUIRED", "NOTIFIED", "ACCEPTED", "DECLINED", "WITHDRAWN"]
VerificationStatus = Literal["PENDING", "VERIFIED", "REJECTED"]
LocationSource = Literal["GPS", "PLACE"]
RejectReason = Literal["FALSE_REPORT", "DUPLICATE", "OTHER"]
TrafficStatus = Literal["NORMAL", "BLOCKED", "DIVERSION_INITIATED"]
UTCDateTime = Annotated[datetime, AfterValidator(as_utc)]


class IncidentCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=128)
    phone: str = Field(min_length=7, max_length=32)
    email: str = Field(min_length=6, max_length=320)
    transcript: str = ""
    location: str = Field(min_length=1, max_length=255)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    # GPS = the witness's phone position; PLACE = centre of the place they named.
    location_source: LocationSource | None = None
    location_accuracy_m: int | None = Field(default=None, ge=0, le=100_000)
    vehicles: list[str] = Field(default_factory=list)
    vehicle_details: list["VehicleDetail"] = Field(default_factory=list, max_length=20)
    injury_reported: bool = False
    road_blocked: bool = False
    priority: Priority = "MEDIUM"

    @model_validator(mode="after")
    def location_source_needs_a_position(self) -> "IncidentCreate":
        # A source or accuracy without coordinates means nothing; keep the record honest.
        if self.latitude is None or self.longitude is None:
            self.location_source = None
            self.location_accuracy_m = None
        elif self.location_source != "GPS":
            self.location_accuracy_m = None
        allowed_types = {vehicle.strip().lower() for vehicle in self.vehicles}
        if any(detail.vehicle_type not in allowed_types for detail in self.vehicle_details):
            raise ValueError("Vehicle details must match a reported vehicle type")
        return self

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
    timestamp: UTCDateTime
    event: str
    message: str


class VehicleDetail(BaseModel):
    model_config = ConfigDict(extra="forbid")
    vehicle_type: str = Field(min_length=1, max_length=40)
    registration_plate: str | None = Field(default=None, max_length=16)
    description: str | None = Field(default=None, max_length=160)

    @field_validator("vehicle_type")
    @classmethod
    def normalize_vehicle_type(cls, value: str) -> str:
        return value.strip().lower()

    @field_validator("registration_plate")
    @classmethod
    def normalize_registration_plate(cls, value: str | None) -> str | None:
        return value.strip().upper() or None if value is not None else None

    @field_validator("description")
    @classmethod
    def normalize_description(cls, value: str | None) -> str | None:
        return value.strip() or None if value is not None else None


class WitnessContact(BaseModel):
    """Who reported it — shown to police only, so they can call back to verify."""
    name: str
    phone: str | None = None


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
    verification_status: VerificationStatus = "PENDING"
    location_source: LocationSource | None = None
    location_accuracy_m: int | None = None
    district: str | None = None
    created_at: UTCDateTime
    updated_at: UTCDateTime
    timeline: list[IncidentEventOut]
    # Filled only for police responses (never for hospitals or admins).
    witness: WitnessContact | None = None


class PoliceIncidentOut(IncidentOut):
    """Per-vehicle details are restricted to police incident responses."""
    vehicle_details: list[VehicleDetail] = Field(default_factory=list)


class ReporterTimelineEvent(BaseModel):
    timestamp: UTCDateTime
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
    verification_status: VerificationStatus = "PENDING"
    timeline: list[ReporterTimelineEvent]
    created_at: UTCDateTime
    updated_at: UTCDateTime


class GuestTrackingTimelineEvent(BaseModel):
    timestamp: UTCDateTime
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
    verification_status: VerificationStatus = "PENDING"
    assigned_hospital_name: str | None
    created_at: UTCDateTime
    updated_at: UTCDateTime
    timeline: list[GuestTrackingTimelineEvent]


class RejectReport(BaseModel):
    model_config = ConfigDict(extra="forbid")
    reason: RejectReason
    note: str | None = Field(default=None, max_length=500)
