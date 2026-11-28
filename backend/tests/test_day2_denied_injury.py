from app.services.ai_extraction import extract_accident_information


def test_explicitly_denied_injury_is_not_missing_or_uncertain():
    data = extract_accident_information("Nobody is injured.")
    assert data["injury_reported"] is False
    assert "injury_reported" not in data["missing_fields"]
    assert "injury_reported" not in data["uncertain_fields"]
