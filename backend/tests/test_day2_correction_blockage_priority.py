from app.routes.analyze import analyze
from app.schemas.analysis import AnalysisCorrections, AnalysisRequest


def test_corrected_road_blockage_recalculates_priority():
    transcript = "Accident near Kakkanad."
    original = analyze(AnalysisRequest(transcript=transcript))
    corrected = analyze(AnalysisRequest(
        transcript=transcript,
        extracted=original,
        corrections=AnalysisCorrections(road_blocked=True),
    ))
    assert corrected.road_blocked is True
    assert corrected.priority == "HIGH"
