from app.services.ai_extraction import extract_accident_information


def test_road_block_question_remains_uncertain():
    data = extract_accident_information("Road block aanu?")
    assert data["road_blocked"] is False
    assert "road_blocked" in data["missing_fields"]
    assert "road_blocked" in data["uncertain_fields"]
