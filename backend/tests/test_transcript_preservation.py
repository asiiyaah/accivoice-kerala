from app.routes.analyze import analyze
from app.schemas.analysis import AnalysisRequest


def test_normalization_does_not_change_original_transcript_echo():
    transcript = "Uh, bike bike accidant near Kakkanad."
    response = analyze(AnalysisRequest(transcript=transcript))
    assert response.transcript == transcript
    assert response.location == "Kakkanad"
