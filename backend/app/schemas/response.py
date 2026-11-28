from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.incident import AmbulanceStatus, HospitalStatus, PoliceStatus, TrafficStatus


class StatusUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    status: str
    message: str | None = None
    hospital_name: str | None = None


class ResponseUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    police_status: PoliceStatus | None = None
    ambulance_status: AmbulanceStatus | None = None
    hospital_status: HospitalStatus | None = None
    traffic_status: TrafficStatus | None = None
    message: str | None = None
    hospital_name: str | None = None


class VoiceUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    transcript: str = ""
    police_status: PoliceStatus | None = None
    ambulance_status: AmbulanceStatus | None = None
    hospital_status: HospitalStatus | None = None
    traffic_status: TrafficStatus | None = None
    message: str | None = None


class NearbyFacility(BaseModel):
    id: str
    name: str
    type: Literal["hospital", "police", "ambulance"]
    latitude: float
    longitude: float
    distance_km: float = Field(ge=0)
