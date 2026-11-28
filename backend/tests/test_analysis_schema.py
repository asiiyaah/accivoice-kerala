import pytest
from pydantic import ValidationError

from app.schemas.analysis import (
    AnalysisLanguage,
    AnalysisPriority,
    AnalysisRequest,
    AnalysisResponse,
    MissingAnalysisField,
)


def test_request_preserves_transcript_without_trimming():
    request = AnalysisRequest(transcript="  Bike accident near Kakkanad.  ")
    assert request.transcript == "  Bike accident near Kakkanad.  "


@pytest.mark.parametrize("transcript", ["", "   ", "\n\t"])
def test_request_rejects_empty_or_whitespace_transcripts(transcript):
    with pytest.raises(ValidationError):
        AnalysisRequest(transcript=transcript)


def test_response_defaults_are_valid_and_contract_shaped():
    response = AnalysisResponse(transcript="Accident happened.")
    assert response.model_dump(mode="json") == {
        "transcript": "Accident happened.",
        "location": None,
        "vehicles": [],
        "injury_reported": False,
        "road_blocked": False,
        "priority": "MEDIUM",
        "language": "UNKNOWN",
        "missing_fields": [],
        "uncertain_fields": [],
    }


def test_response_normalizes_vehicle_names_and_accepts_shared_values():
    response = AnalysisResponse(
        transcript="Test",
        location="Kakkanad Junction",
        vehicles=[" Bike ", "CAR"],
        injury_reported=True,
        road_blocked=True,
        priority=AnalysisPriority.HIGH,
        language=AnalysisLanguage.MANGLISH,
        missing_fields=[MissingAnalysisField.VEHICLES],
    )
    assert response.vehicles == ["bike", "car"]
    assert response.priority == AnalysisPriority.HIGH
    assert response.language == AnalysisLanguage.MANGLISH


def test_priority_rejects_values_outside_member_two_contract():
    with pytest.raises(ValidationError):
        AnalysisResponse(transcript="Test", priority="LOW")
