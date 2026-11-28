from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

Priority = Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"]
IncidentStatus = Literal["REPORTED", "CONFIRMED", "RESPONDING", "RESOLVED"]
PoliceStatus = Literal["PENDING", "DISPATCHED", "ARRIVED"]
AmbulanceStatus = Literal["NOT_REQUIRED", "REQUESTED", "DISPATCHED", "EN_ROUTE", "ARRIVED"]
HospitalStatus = Literal["NOT_REQUIRED", "NOTIFIED", "ACCEPTED"]
TrafficStatus = Literal["NORMAL", "BLOCKED", "DIVERSION_INITIATED"]


class IncidentCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    transcript: str = ""
    location: str = Field(min_length=1, max_length=255)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    vehicles: list[str] = Field(default_factory=list)
    injury_reported: bool = False
    road_blocked: bool = False
    priority: Priority = "MEDIUM"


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
    latitude: float
    longitude: float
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
