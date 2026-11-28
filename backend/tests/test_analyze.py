import pytest
from pydantic import ValidationError

from app.routes.analyze import analyze
from app.schemas.analysis import AnalysisRequest


def test_analyze_returns_structured_fields_and_preserves_original_transcript():
    transcript = "  Bike accident near Kakkanad. Rider injured. Road blocked.  "
    response = analyze(AnalysisRequest(transcript=transcript))
    data = response.model_dump(mode="json")

    assert data["transcript"] == transcript
    assert data["location"] == "Kakkanad"
    assert data["vehicles"] == ["bike"]
    assert data["injury_reported"] is True
    assert data["road_blocked"] is True
    assert data["priority"] == "HIGH"
    assert data["language"] == "English"


def test_analyze_uses_correction_without_changing_transcript_echo():
    transcript = (
        "Accident near Kalamassery. Bike involved.\n"
        "Correction from witness: I said Kakkanad, not Kalamassery"
    )
    response = analyze(AnalysisRequest(transcript=transcript))
    assert response.transcript == transcript
    assert response.location == "Kakkanad"


def test_analyze_request_validation_rejects_blank_transcript():
    with pytest.raises(ValidationError):
        AnalysisRequest(transcript="   ")
