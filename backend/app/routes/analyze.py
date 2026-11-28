"""Transcript-only accident analysis endpoint."""

from fastapi import APIRouter, Depends, HTTPException

from app.models.user import User
from app.routes.dependencies import require_reporter
from app.schemas.analysis import AnalysisRequest, AnalysisResponse
from app.services.ai_extraction import extract_accident_information
from app.services.correction_service import apply_analysis_corrections
from app.services.priority_service import classify_priority

router = APIRouter(tags=["analysis"])


@router.post(
    "/api/analyze",
    response_model=AnalysisResponse,
    summary="Analyze an accident transcript",
    description=(
        "Extract reported accident details from transcript text. This prototype uses deterministic "
        "mock rules; it does not transcribe audio or create an incident."
    ),
    responses={
        422: {"description": "Transcript is blank, too long, or has an invalid request shape."},
        500: {"description": "Transcript analysis failed."},
    },
)
def analyze(
    payload: AnalysisRequest,
    _: User = Depends(require_reporter),
) -> AnalysisResponse:
    """Return structured analysis without writing to the incident database."""
    try:
        if payload.extracted is not None and payload.corrections is not None:
            return apply_analysis_corrections(payload.extracted, payload.corrections)

        facts = extract_accident_information(payload.transcript)
        priority = classify_priority(
            payload.transcript,
            injury_reported=bool(facts["injury_reported"]),
            road_blocked=bool(facts["road_blocked"]),
        )
        return AnalysisResponse(
            transcript=payload.transcript,
            **facts,
            priority=priority,
        )
    except Exception as exc:
        # Keep internal implementation details out of the public error response.
        raise HTTPException(status_code=500, detail="Transcript analysis failed") from exc
