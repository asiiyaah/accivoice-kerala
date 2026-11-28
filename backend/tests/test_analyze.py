import pytest
from pydantic import ValidationError

from app.main import app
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


def test_openapi_documents_analysis_request_and_response_examples():
    operation = app.openapi()["paths"]["/api/analyze"]["post"]
    assert operation["summary"] == "Analyze an accident transcript"
    assert "422" in operation["responses"]
    assert "500" in operation["responses"]
    request_schema = AnalysisRequest.model_json_schema()
    assert request_schema["examples"][0]["transcript"].startswith("Bike accident")
