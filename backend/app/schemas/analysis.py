"""Request and response contracts for transcript analysis."""

from enum import StrEnum

from pydantic import BaseModel, ConfigDict, Field, field_validator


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


class AnalysisRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    transcript: str = Field(min_length=1, max_length=5000)

    @field_validator("transcript")
    @classmethod
    def transcript_must_contain_text(cls, transcript: str) -> str:
        if not transcript.strip():
            raise ValueError("Transcript cannot be blank")
        return transcript


class AnalysisResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    transcript: str
    location: str | None = None
    vehicles: list[str] = Field(default_factory=list)
    injury_reported: bool = False
    road_blocked: bool = False
    priority: AnalysisPriority = AnalysisPriority.MEDIUM
    language: AnalysisLanguage = AnalysisLanguage.UNKNOWN
    missing_fields: list[MissingAnalysisField] = Field(default_factory=list)
    uncertain_fields: list[str] = Field(default_factory=list)

    @field_validator("vehicles")
    @classmethod
    def vehicle_names_are_lowercase(cls, vehicles: list[str]) -> list[str]:
        return [vehicle.strip().lower() for vehicle in vehicles if vehicle.strip()]


__all__ = [
    "AnalysisLanguage",
    "AnalysisPriority",
    "AnalysisRequest",
    "AnalysisResponse",
    "MissingAnalysisField",
]
