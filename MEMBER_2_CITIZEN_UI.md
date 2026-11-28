# Member 2 - Citizen Experience

## Goal
Build the complete witness-side accident reporting experience.

## Own These Files
- `frontend/app/`
- `frontend/components/`
- `frontend/lib/api.ts`
- `frontend/types/incident.ts`

## Screens
1. Home
2. Report Accident
3. Listening
4. Transcript
5. "Here's what I understood"
6. Confirm / Correct
7. Incident Submitted
8. Incident Status

## User Flow
Home -> Report Accident -> Speak naturally -> Transcript -> AI understanding -> Confirm -> Incident created -> Status.

## Voice-First Requirement
The user should not need to fill out an accident form.

The user should be able to correct information through voice.

Example:
> "I said Kakkanad, not Kalamassery."

The UI should send the correction back to the AI pipeline.

## Shared Incident Structure

```ts
interface Incident {
  id: string
  transcript: string
  location: string
  vehicles: string[]
  injury_reported: boolean
  road_blocked: boolean
  priority: "CRITICAL" | "HIGH" | "MEDIUM"
  status: string
}
```

## Integration
Initially use mock JSON, then connect to:
- `POST /api/analyze`
- `POST /api/incidents`
- `GET /api/incidents/{id}`

## UI Priorities
1. Mobile-first
2. Very large Report Accident button
3. Clear listening state
4. Easy-to-understand confirmation
5. Minimal typing
6. Clear emergency status

## Definition of Done
A witness can complete Speak -> Review -> Confirm -> Submit without manually filling an accident form.

## Suggested Commits
- `feat(ui): add accident reporting flow`
- `feat(ui): add transcript confirmation`
- `feat(ui): add incident status screen`
