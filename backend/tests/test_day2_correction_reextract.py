from app.routes.analyze import analyze
from app.schemas.analysis import AnalysisCorrections, AnalysisRequest


def test_structured_correction_applies_without_rerunning_extraction(monkeypatch):
    transcript = "Bike accident near Kakkanad. Rider injured."
    original = analyze(AnalysisRequest(transcript=transcript))

    def extraction_must_not_run(_transcript):
        raise AssertionError("Structured corrections must not rerun extraction")

    monkeypatch.setattr("app.routes.analyze.extract_accident_information", extraction_must_not_run)
    corrected = analyze(AnalysisRequest(
        transcript=transcript,
        extracted=original,
        corrections=AnalysisCorrections(location="Edappally", injury_reported=False),
    ))

    assert corrected.location == "Edappally"
    assert corrected.injury_reported is False
    assert corrected.priority == "MEDIUM"
    assert corrected.transcript == transcript
    assert original.location == "Kakkanad"
