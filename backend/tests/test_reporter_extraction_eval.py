"""Sanity checks for the synthetic extraction-evaluation corpus and metrics."""

from scripts.evaluate_reporter_extraction import evaluate, load_cases


def test_corpus_covers_reporter_languages_and_edge_cases():
    cases = load_cases()
    assert {case["language"] for case in cases} >= {"Malayalam", "English", "Manglish"}
    assert any(case["expected"]["vehicles"] == [] for case in cases)
    assert any(case["expected"]["uncertain_fields"] for case in cases)


def test_evaluation_reports_field_accuracy_vehicle_metrics_and_examples():
    result = evaluate()
    assert result["cases"] == len(load_cases())
    assert set(result["field_exact_match"]) == {
        "location", "injury_reported", "road_blocked", "priority", "language", "uncertain_fields", "vehicles"
    }
    assert set(result["vehicle_micro"]) == {"precision", "recall", "f1"}
    assert all(0.0 <= value <= 1.0 for value in result["field_exact_match"].values())


def test_evaluation_metrics_are_exact_for_a_known_prediction(monkeypatch):
    case = {
        "id": "metric-check",
        "language": "English",
        "transcript": "synthetic",
        "expected": {
            "location": "Kochi",
            "vehicles": ["bike"],
            "injury_reported": True,
            "road_blocked": False,
            "priority": "HIGH",
            "uncertain_fields": [],
        },
    }
    prediction = {
        "location": "Kochi",
        "vehicles": ["bike"],
        "injury_reported": True,
        "road_blocked": False,
        "priority": "HIGH",
        "language": "English",
        "uncertain_fields": [],
    }
    monkeypatch.setattr("scripts.evaluate_reporter_extraction._prediction", lambda _: prediction)
    result = evaluate([case])
    assert all(score == 1.0 for score in result["field_exact_match"].values())
    assert result["vehicle_micro"] == {"precision": 1.0, "recall": 1.0, "f1": 1.0}
    assert result["failures"] == []
