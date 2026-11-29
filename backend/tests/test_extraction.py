import pytest

from app.services.ai_extraction import extract_accident_information, is_critical_report


ENGLISH = "Bike accident near Kakkanad. Rider injured. Road blocked."
MANGLISH = (
    "Kakkanad junctioninte aduthu oru accident undayi. Bike-um car-um aanu. "
    "Bike rider injured aanu. Road block aanu."
)
MALAYALAM = "കാക്കനാട് ജംഗ്ഷനടുത്ത് ഒരു അപകടം ഉണ്ടായി. ബൈക്കും കാറും ഇടിച്ചു. ബൈക്ക് യാത്രക്കാരന് പരിക്കേറ്റു. റോഡിൽ ഗതാഗത തടസ്സമുണ്ട്."


@pytest.mark.parametrize(
    ("transcript", "language", "location", "vehicles"),
    [
        (ENGLISH, "English", "Kakkanad", ["bike"]),
        (MANGLISH, "Manglish", "Kakkanad Junction", ["bike", "car"]),
        (MALAYALAM, "Malayalam", "കാക്കനാട് ജംഗ്ഷൻ", ["bike", "car"]),
    ],
)
def test_multilingual_extraction(transcript, language, location, vehicles):
    data = extract_accident_information(transcript)
    assert data["language"] == language
    assert data["location"] == location
    assert data["vehicles"] == vehicles
    assert data["injury_reported"] is True
    assert data["road_blocked"] is True
    assert data["missing_fields"] == []


def test_incomplete_report_keeps_unknowns_visible():
    data = extract_accident_information("Accident happened.")
    assert data["location"] is None
    assert data["vehicles"] == []
    assert data["injury_reported"] is False
    assert data["road_blocked"] is False
    assert set(data["missing_fields"]) == {"location", "vehicles", "injury_reported", "road_blocked"}


@pytest.mark.parametrize(
    ("transcript", "location"),
    [
        ("Accident at Kakkanad junctionil.", "Kakkanad Junction"),
        ("Edappally signal-il accident.", "Edappally Signal"),
        ("Vyttila accident.", "Vyttila"),
        ("Accident near Thevara.", "Thevara"),
        ("കാക്കനാട് ജംഗ്ഷനടുത്ത് അപകടം.", "കാക്കനാട് ജംഗ്ഷൻ"),
    ],
)
def test_kerala_place_and_landmark_variants(transcript, location):
    assert extract_accident_information(transcript)["location"] == location


def test_explicit_no_injury_and_no_location():
    data = extract_accident_information("Car accident near Ernakulam. Nobody is injured.")
    assert data["location"] == "Ernakulam"
    assert data["vehicles"] == ["car"]
    assert data["injury_reported"] is False
    assert "injury_reported" not in data["missing_fields"]
    assert data["road_blocked"] is False
    assert "road_blocked" in data["missing_fields"]


def test_ambiguous_vehicle_report_is_not_guessed():
    data = extract_accident_information("Something happened near the junction. I am not sure what vehicles were involved.")
    assert data["location"] is None
    assert "location" in data["uncertain_fields"]
    assert data["vehicles"] == []
    assert "vehicles" in data["uncertain_fields"]
    assert "vehicles" in data["missing_fields"]


@pytest.mark.parametrize(
    ("transcript", "field"),
    [
        ("Accident near Kakkanad. I am not sure whether anyone was injured.", "injury_reported"),
        ("Accident near Kakkanad. I am not sure whether the road is blocked.", "road_blocked"),
    ],
)
def test_uncertain_boolean_facts_are_not_treated_as_reported(transcript, field):
    data = extract_accident_information(transcript)
    assert data[field] is False
    assert field in data["uncertain_fields"]
    assert field in data["missing_fields"]


def test_correction_resolves_an_uncertain_vehicle_field():
    data = extract_accident_information(
        "Accident near Kakkanad. I am not sure what vehicles were involved.\n"
        "Correction from witness: There was a scooter"
    )
    assert data["vehicles"] == ["scooter"]
    assert "vehicles" not in data["uncertain_fields"]
    assert "vehicles" not in data["missing_fields"]


def test_correction_replaces_original_location_and_later_correction_wins():
    transcript = (
        "Accident near Kalamassery. Bike involved.\n"
        "Correction from witness: I said Kakkanad, not Kalamassery\n"
        "Correction from witness: I said Aluva, not Kakkanad"
    )
    data = extract_accident_information(transcript)
    assert data["location"] == "Aluva"
    assert data["vehicles"] == ["bike"]


def test_vehicle_correction_overrides_original_vehicle():
    data = extract_accident_information(
        "Bike accident near Kakkanad.\nCorrection from witness: I said scooter, not bike"
    )
    assert data["vehicles"] == ["scooter"]


@pytest.mark.parametrize("transcript", ["Person is unconscious.", "Rider is not breathing.", "The person is trapped."])
def test_explicit_life_threatening_reports_are_critical(transcript):
    assert is_critical_report(transcript)


def test_injury_alone_is_not_critical():
    assert not is_critical_report("Rider injured")


def test_might_be_injured_with_uncertainty_is_not_treated_as_confirmed():
    data = extract_accident_information("One person may be injured, I am not sure.")
    assert data["injury_reported"] is False
    assert "injury_reported" in data["missing_fields"]
    assert "injury_reported" in data["uncertain_fields"]


@pytest.mark.parametrize(
    ("transcript", "field"),
    [
        ("One person might be injured.", "injury_reported"),
        ("Is anyone injured?", "injury_reported"),
        ("പരിക്കുണ്ടോ?", "injury_reported"),
        ("Road block aanu?", "road_blocked"),
    ],
)
def test_hedged_or_question_form_facts_are_uncertain(transcript, field):
    data = extract_accident_information(transcript)
    assert data[field] is False
    assert field in data["uncertain_fields"]
    assert field in data["missing_fields"]


def test_incomplete_generic_junction_location_is_not_guessed():
    data = extract_accident_information("Accident near the junction.")
    assert data["location"] is None
    assert "location" in data["missing_fields"]
    assert "location" in data["uncertain_fields"]


def test_unmentioned_boolean_facts_are_marked_missing_not_explicitly_denied():
    data = extract_accident_information("Bike accident near Kakkanad.")
    assert data["injury_reported"] is False
    assert data["road_blocked"] is False
    assert {"injury_reported", "road_blocked"} <= set(data["missing_fields"])


def test_explicitly_denied_injury_is_not_missing_or_uncertain():
    data = extract_accident_information("Nobody is injured.")
    assert data["injury_reported"] is False
    assert "injury_reported" not in data["missing_fields"]
    assert "injury_reported" not in data["uncertain_fields"]
