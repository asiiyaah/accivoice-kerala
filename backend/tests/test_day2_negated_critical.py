from app.schemas.analysis import AnalysisPriority
from app.services.priority_service import classify_priority


def test_negated_critical_cues_do_not_raise_priority():
    assert classify_priority("Rider is not unconscious", False, False) == AnalysisPriority.MEDIUM
