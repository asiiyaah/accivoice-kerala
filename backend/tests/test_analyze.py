import pytest
from fastapi import HTTPException
from pydantic import ValidationError

from app.main import app
from app.routes.analyze import analyze
from app.schemas.analysis import AnalysisCorrections, AnalysisRequest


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


def test_structured_correction_applies_edits_without_reextracting(monkeypatch):
    transcript = "Bike accident near Kakkanad. Rider injured."
    original = analyze(AnalysisRequest(transcript=transcript))

    def extraction_must_not_run(_transcript):
        raise AssertionError("Structured corrections must not rerun extraction")

    monkeypatch.setattr("app.routes.analyze.extract_accident_information", extraction_must_not_run)
    request = AnalysisRequest(
        transcript=transcript,
        extracted=original,
        corrections=AnalysisCorrections(location="Edappally", vehicles=["Motorcycle"], injury_reported=False),
    )
    corrected = analyze(request)

    assert corrected.transcript == transcript
    assert corrected.location == "Edappally"
    assert corrected.vehicles == ["bike"]
    assert corrected.injury_reported is False
    assert corrected.priority == "MEDIUM"
    assert original.location == "Kakkanad"
    assert original.injury_reported is True


@pytest.mark.parametrize(
    "corrections",
    [
        {"injury_reported": "false"},
        {"road_blocked": 1},
        {"vehicles": ["airplane"]},
        {"vehicles": "bike"},
        {},
    ],
)
def test_invalid_structured_corrections_are_rejected(corrections):
    with pytest.raises(ValidationError):
        AnalysisCorrections.model_validate(corrections)


def test_structured_correction_requires_matching_original_transcript():
    original = analyze(AnalysisRequest(transcript="Accident near Kakkanad."))
    with pytest.raises(ValidationError):
        AnalysisRequest(
            transcript="Different report",
            extracted=original,
            corrections=AnalysisCorrections(location="Edappally"),
        )


def test_corrected_road_blockage_recalculates_priority():
    transcript = "Accident near Kakkanad."
    original = analyze(AnalysisRequest(transcript=transcript))
    corrected = analyze(
        AnalysisRequest(
            transcript=transcript,
            extracted=original,
            corrections=AnalysisCorrections(road_blocked=True),
        )
    )
    assert corrected.road_blocked is True
    assert corrected.priority == "HIGH"


def test_unexpected_extraction_failure_returns_safe_500(monkeypatch):
    def fail(_transcript):
        raise RuntimeError("internal diagnostic with secret-like detail")

    monkeypatch.setattr("app.routes.analyze.extract_accident_information", fail)
    with pytest.raises(HTTPException) as error:
        analyze(AnalysisRequest(transcript="Accident near Kakkanad."))
    assert error.value.status_code == 500
    assert error.value.detail == "Transcript analysis failed"
    assert "secret-like" not in error.value.detail
