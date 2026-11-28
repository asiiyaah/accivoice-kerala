from app.services.ai_extraction import extract_accident_information


def test_unmentioned_booleans_are_marked_missing():
    data = extract_accident_information("Bike accident near Kakkanad.")
    assert data["injury_reported"] is False
    assert data["road_blocked"] is False
    assert {"injury_reported", "road_blocked"} <= set(data["missing_fields"])
