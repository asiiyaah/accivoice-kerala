import pytest

from app.services.ai_extraction import extract_accident_information


@pytest.mark.parametrize("transcript", ["Is anyone injured?", "പരിക്കുണ്ടോ?"])
def test_injury_questions_remain_uncertain(transcript):
    data = extract_accident_information(transcript)
    assert data["injury_reported"] is False
    assert "injury_reported" in data["missing_fields"]
    assert "injury_reported" in data["uncertain_fields"]
