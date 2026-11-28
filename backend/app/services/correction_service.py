"""Apply validated citizen corrections to an existing analysis without re-extraction."""

from app.schemas.analysis import AnalysisCorrections, AnalysisResponse
from app.services.priority_service import classify_priority


def apply_analysis_corrections(
    extracted: AnalysisResponse,
    corrections: AnalysisCorrections,
) -> AnalysisResponse:
    """Return an updated analysis while preserving the original transcript and input object."""
    data = extracted.model_dump(mode="json")
    supplied_fields = corrections.model_fields_set
    missing = set(data["missing_fields"])
    uncertain = set(data["uncertain_fields"])

    for field in supplied_fields:
        value = getattr(corrections, field)
        data[field] = value
        uncertain.discard(field)
        if field == "location" and value is None:
            missing.add(field)
        else:
            # Supplying a correction explicitly resolves the corresponding missing field.
            missing.discard(field)

    data["missing_fields"] = sorted(missing)
    data["uncertain_fields"] = sorted(uncertain)
    data["priority"] = classify_priority(
        extracted.transcript,
        injury_reported=data["injury_reported"],
        road_blocked=data["road_blocked"],
    )
    return AnalysisResponse.model_validate(data)
