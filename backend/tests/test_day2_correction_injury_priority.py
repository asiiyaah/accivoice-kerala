from app.routes.analyze import analyze
from app.schemas.analysis import AnalysisCorrections, AnalysisRequest


def test_corrected_injury_recalculates_priority():
    transcript = "Bike accident near Kakkanad. Rider injured."
    original = analyze(AnalysisRequest(transcript=transcript))
    corrected = analyze(AnalysisRequest(
        transcript=transcript,
        extracted=original,
        corrections=AnalysisCorrections(injury_reported=False),
    ))
    assert original.priority == "HIGH"
    assert corrected.injury_reported is False
    assert corrected.priority == "MEDIUM"
