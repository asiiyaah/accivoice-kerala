# Member 1 - Voice & AI Pipeline

## Goal
Build the voice-to-structured-accident-information pipeline.

## Own These Files
- `backend/app/routes/analyze.py`
- `backend/app/services/ai_extraction.py`
- `frontend/components/VoiceButton.tsx`

## Responsibilities
- Receive transcript from Wispr Flow
- Extract accident information
- Support Malayalam, Manglish, and English
- Identify location, vehicles, injury_reported, road_blocked, and priority
- Preserve the original transcript
- Handle uncertain or missing information
- Parse officer voice updates

## Input

```json
{
  "transcript": "Kakkanad junctioninte aduthu oru accident undayi..."
}
```

## Output

```json
{
  "location": "Kakkanad Junction",
  "vehicles": ["bike", "car"],
  "injury_reported": true,
  "road_blocked": true,
  "priority": "HIGH",
  "transcript": "Kakkanad junctioninte aduthu..."
}
```

## Priority Rules
- `CRITICAL`: Immediate life-threatening situation reported.
- `HIGH`: Injury reported, serious-looking accident, or major road blockage.
- `MEDIUM`: Accident reported but no serious injury/blockage reported.

## Important
- Do not diagnose medical conditions.
- Do not invent information that was not present in the transcript.
- Do not create the incident directly. Return structured data for Member 3's backend.

## Definition of Done
Transcript -> AI extraction -> Valid JSON -> Frontend can display the result -> Correction can produce updated JSON.

## Suggested Commits
- `feat(ai): add accident extraction`
- `feat(ai): support multilingual extraction`
- `feat(ai): add voice response parsing`
