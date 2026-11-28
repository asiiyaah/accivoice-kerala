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
    model_config = ConfigDict(
        extra="forbid",
        json_schema_extra={
            "examples": [
                {"transcript": "Bike accident near Kakkanad. Rider injured. Road blocked."}
            ]
        },
    )

    transcript: str = Field(
        min_length=1,
        max_length=5000,
        description="Original witness transcript. Audio is not accepted by this endpoint.",
    )

    @field_validator("transcript")
    @classmethod
    def transcript_must_contain_text(cls, transcript: str) -> str:
        if not transcript.strip():
            raise ValueError("Transcript cannot be blank")
        return transcript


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


__all__ = [
    "AnalysisLanguage",
    "AnalysisPriority",
    "AnalysisRequest",
    "AnalysisResponse",
    "MissingAnalysisField",
]
