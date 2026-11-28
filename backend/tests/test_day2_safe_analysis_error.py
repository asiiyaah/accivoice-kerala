import pytest
from fastapi import HTTPException

from app.routes.analyze import analyze
from app.schemas.analysis import AnalysisRequest


def test_unexpected_extraction_failure_returns_safe_500(monkeypatch):
    def fail(_transcript):
        raise RuntimeError("internal diagnostic with secret-like detail")

    monkeypatch.setattr("app.routes.analyze.extract_accident_information", fail)
    with pytest.raises(HTTPException) as error:
        analyze(AnalysisRequest(transcript="Accident near Kakkanad."))
    assert error.value.status_code == 500
    assert error.value.detail == "Transcript analysis failed"
    assert "secret-like" not in error.value.detail
