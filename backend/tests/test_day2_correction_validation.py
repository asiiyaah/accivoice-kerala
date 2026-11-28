import pytest
from pydantic import ValidationError

from app.schemas.analysis import AnalysisCorrections


@pytest.mark.parametrize("corrections", [
    {"injury_reported": "false"},
    {"road_blocked": 1},
    {"vehicles": ["airplane"]},
    {"vehicles": "bike"},
    {},
])
def test_invalid_structured_corrections_are_rejected(corrections):
    with pytest.raises(ValidationError):
        AnalysisCorrections.model_validate(corrections)
