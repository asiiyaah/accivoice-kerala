from app.services.ai_extraction import extract_accident_information


def test_generic_junction_location_is_not_guessed():
    data = extract_accident_information("Accident near the junction.")
    assert data["location"] is None
    assert "location" in data["missing_fields"]
    assert "location" in data["uncertain_fields"]
