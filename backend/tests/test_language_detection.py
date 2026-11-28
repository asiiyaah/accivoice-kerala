from app.services.ai_extraction import extract_accident_information
from app.services.language_service import detect_language


def test_standalone_english_fillers_do_not_misclassify_language_as_manglish():
    data = extract_accident_information("Um, uh, accident near Kakkanad.")
    assert data["language"] == "English"


def test_manglish_vehicle_um_suffix_is_recognized():
    assert detect_language("Bike-um car-um") == "Manglish"
