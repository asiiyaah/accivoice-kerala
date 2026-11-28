"""Request and response contracts for transcript analysis."""

from enum import StrEnum
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, StrictBool, field_validator, model_validator


class AnalysisLanguage(StrEnum):
    MALAYALAM = "Malayalam"
    MANGLISH = "Manglish"
    ENGLISH = "English"
    UNKNOWN = "UNKNOWN"


class AnalysisPriority(StrEnum):
    CRITICAL = "CRITICAL"
    HIGH = "HIGH"
    MEDIUM = "MEDIUM"


class MissingAnalysisField(StrEnum):
    LOCATION = "location"
    VEHICLES = "vehicles"
    INJURY_REPORTED = "injury_reported"
    ROAD_BLOCKED = "road_blocked"


VehicleCorrection = Literal[
    "bike",
    "scooter",
    "car",
    "bus",
    "lorry",
    "auto",
    "bicycle",
    "pedestrian",
]


class AnalysisResponse(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        json_schema_extra={
            "examples": [
                {
                    "transcript": "Bike accident near Kakkanad. Rider injured. Road blocked.",
                    "location": "Kakkanad",
                    "vehicles": ["bike"],
                    "injury_reported": True,
                    "road_blocked": True,
                    "priority": "HIGH",
                    "language": "English",
                    "missing_fields": [],
                    "uncertain_fields": [],
                }
            ]
        },
    )

    transcript: str = Field(description="Unchanged original transcript supplied by the caller.")
    location: str | None = Field(default=None, description="Stated location, or null when not understood.")
    vehicles: list[str] = Field(default_factory=list, description="Lowercase vehicle names recognized in the transcript.")
    injury_reported: bool = Field(default=False, description="False when injury was not reported; check missing_fields.")
    road_blocked: bool = Field(default=False, description="False when blockage was not reported; check missing_fields.")
    priority: AnalysisPriority = AnalysisPriority.MEDIUM
    language: AnalysisLanguage = AnalysisLanguage.UNKNOWN
    missing_fields: list[MissingAnalysisField] = Field(default_factory=list)
    uncertain_fields: list[str] = Field(default_factory=list)

    @field_validator("vehicles")
    @classmethod
    def vehicle_names_are_lowercase(cls, vehicles: list[str]) -> list[str]:
        return [vehicle.strip().lower() for vehicle in vehicles if vehicle.strip()]


class AnalysisCorrections(BaseModel):
    """Validated user edits. Omitted fields are left unchanged."""

    model_config = ConfigDict(extra="forbid")

    location: str | None = None
    vehicles: list[VehicleCorrection] | None = None
    injury_reported: StrictBool | None = None
    road_blocked: StrictBool | None = None

    @field_validator("location")
    @classmethod
    def nonempty_location_when_provided(cls, location: str | None) -> str | None:
        if location is not None and not location.strip():
            raise ValueError("Location must contain text or be null")
        return location.strip() if location is not None else None

    @field_validator("vehicles", mode="before")
    @classmethod
    def normalize_vehicle_corrections(cls, vehicles: object) -> object:
        if vehicles is None:
            return None
        if not isinstance(vehicles, list):
            raise ValueError("Vehicles must be a list of supported vehicle names")

        aliases = {
            "motorcycle": "bike",
            "motorbike": "bike",
            "truck": "lorry",
            "autorickshaw": "auto",
            "rickshaw": "auto",
            "cycle": "bicycle",
        }
        normalized: list[str] = []
        for vehicle in vehicles:
            if not isinstance(vehicle, str) or not vehicle.strip():
                raise ValueError("Each vehicle correction must be a nonempty string")
            value = vehicle.strip().lower()
            normalized.append(aliases.get(value, value))
        return list(dict.fromkeys(normalized))

    @model_validator(mode="after")
    def require_a_valid_edit(self) -> "AnalysisCorrections":
        if not self.model_fields_set:
            raise ValueError("At least one corrected field is required")
        for field in ("vehicles", "injury_reported", "road_blocked"):
            if field in self.model_fields_set and getattr(self, field) is None:
                raise ValueError(f"{field} cannot be null when supplied")
        return self


class AnalysisRequest(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        json_schema_extra={
            "examples": [
                {"transcript": "Bike accident near Kakkanad. Rider injured. Road blocked."},
                {
                    "transcript": "Bike accident near Kakkanad. Rider injured.",
                    "extracted": {
                        "transcript": "Bike accident near Kakkanad. Rider injured.",
                        "location": "Kakkanad",
                        "vehicles": ["bike"],
                        "injury_reported": True,
                        "road_blocked": False,
                        "priority": "HIGH",
                        "language": "English",
                        "missing_fields": ["road_blocked"],
                        "uncertain_fields": [],
                    },
                    "corrections": {"location": "Edappally"},
                },
            ]
        },
    )

    transcript: str = Field(
        min_length=1,
        max_length=5000,
        description="Original witness transcript. Audio is not accepted by this endpoint.",
    )
    extracted: AnalysisResponse | None = Field(
        default=None,
        description="Prior analysis, supplied only when applying structured user corrections.",
    )
    corrections: AnalysisCorrections | None = Field(
        default=None,
        description="Validated user-edited fields; omitted fields retain their prior values.",
    )

    @field_validator("transcript")
    @classmethod
    def transcript_must_contain_text(cls, transcript: str) -> str:
        if not transcript.strip():
            raise ValueError("Transcript cannot be blank")
        return transcript

    @model_validator(mode="after")
    def correction_fields_must_be_paired(self) -> "AnalysisRequest":
        if (self.extracted is None) != (self.corrections is None):
            raise ValueError("extracted and corrections must be supplied together")
        if self.extracted is not None and self.extracted.transcript != self.transcript:
            raise ValueError("The supplied analysis must belong to the same original transcript")
        return self


__all__ = [
    "AnalysisCorrections",
    "AnalysisLanguage",
    "AnalysisPriority",
    "AnalysisRequest",
    "AnalysisResponse",
    "MissingAnalysisField",
]
