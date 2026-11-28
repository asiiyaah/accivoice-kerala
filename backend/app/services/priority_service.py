"""Transparent prototype priority rules based only on reported information."""

from app.schemas.analysis import AnalysisPriority
from app.services.ai_extraction import is_critical_report


def classify_priority(transcript: str, injury_reported: bool, road_blocked: bool) -> AnalysisPriority:
    """Classify reported urgency; these rules are not medically validated."""
    if is_critical_report(transcript):
        return AnalysisPriority.CRITICAL
    if injury_reported or road_blocked:
        return AnalysisPriority.HIGH
    return AnalysisPriority.MEDIUM
