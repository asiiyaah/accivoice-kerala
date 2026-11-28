import pytest
from pydantic import ValidationError

from app.routes.analyze import analyze
from app.schemas.analysis import AnalysisCorrections, AnalysisRequest


def test_structured_correction_requires_matching_original_transcript():
    original = analyze(AnalysisRequest(transcript="Accident near Kakkanad."))
    with pytest.raises(ValidationError):
        AnalysisRequest(
            transcript="Different report",
            extracted=original,
            corrections=AnalysisCorrections(location="Edappally"),
        )
