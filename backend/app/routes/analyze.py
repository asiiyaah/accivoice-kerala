from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from app.models.user import User
from app.routes.dependencies import require_reporter

router = APIRouter(prefix="/api", tags=["analysis"])


class TranscriptRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    transcript: str = Field(min_length=1)


@router.post("/analyze")
def analyze_transcript(
    _payload: TranscriptRequest,
    _: User = Depends(require_reporter),
) -> None:
    # The separate AI/voice feature owns extraction; this route establishes its protected handoff.
    raise HTTPException(status_code=501, detail="Transcript extraction is not configured")
