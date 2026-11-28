import pytest

from app.schemas.analysis import AnalysisPriority
from app.services.priority_service import classify_priority


@pytest.mark.parametrize(
    ("transcript", "injury", "blocked", "expected"),
    [
        ("Person is unconscious", False, False, AnalysisPriority.CRITICAL),
        ("Bike accident", True, False, AnalysisPriority.HIGH),
        ("Road blocked", False, True, AnalysisPriority.HIGH),
        ("Injury reported and road blocked", True, True, AnalysisPriority.HIGH),
        ("Accident reported", False, False, AnalysisPriority.MEDIUM),
    ],
)
def test_priority_rules(transcript, injury, blocked, expected):
    assert classify_priority(transcript, injury, blocked) == expected


def test_unknown_facts_do_not_get_promoted_to_high():
    assert classify_priority("Accident happened", False, False) == AnalysisPriority.MEDIUM


def test_negated_critical_cues_do_not_trigger_critical_priority():
    assert classify_priority("Rider is not unconscious", False, False) == AnalysisPriority.MEDIUM
