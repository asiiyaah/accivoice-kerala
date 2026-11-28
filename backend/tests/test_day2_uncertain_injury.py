from app.services.ai_extraction import extract_accident_information


def test_might_be_injured_with_uncertainty_is_not_confirmed():
    data = extract_accident_information("One person may be injured, I am not sure.")
    assert data["injury_reported"] is False
    assert "injury_reported" in data["missing_fields"]
    assert "injury_reported" in data["uncertain_fields"]
