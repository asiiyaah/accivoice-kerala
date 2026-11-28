from app.services.ai_extraction import extract_accident_information


def test_repeated_words_fillers_and_common_asr_errors_are_normalized_for_extraction():
    data = extract_accident_information(
        "Uh, uh, bike bike accidant near Kakkanad Kakkanad. Rider injurd. Road bloacked."
    )
    assert data["location"] == "Kakkanad"
    assert data["vehicles"] == ["bike"]
    assert data["injury_reported"] is True
    assert data["road_blocked"] is True


def test_mixed_malayalam_and_english_transcript_is_supported():
    data = extract_accident_information(
        "കാക്കനാട് ജംഗ്ഷനടുത്ത് accident. Bike-um car-um involved. Rider injured. Road blocked."
    )
    assert data["language"] == "Malayalam"
    assert data["location"] == "കാക്കനാട് ജംഗ്ഷൻ"
    assert data["vehicles"] == ["bike", "car"]
    assert data["injury_reported"] is True
    assert data["road_blocked"] is True
