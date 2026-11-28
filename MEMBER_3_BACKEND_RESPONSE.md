# Member 3 - Backend & Emergency Response

## Goal
Build the backend that stores incidents and manages the simulated emergency response workflow.

## Own These Files
- `backend/app/main.py`
- `backend/app/config.py`
- `backend/app/database.py`
- `backend/app/models/`
- `backend/app/schemas/`
- `backend/app/routes/incidents.py`
- `backend/app/routes/response.py`
- `backend/app/services/location_service.py`
- `backend/app/services/ambulance_service.py`
- `backend/app/services/hospital_service.py`
- `backend/data/emergency_facilities.json`

## Database
Use SQLite.

Store:
- incident
- transcript
- extracted accident information
- response statuses
- timeline events

## Incident APIs
- `POST /api/incidents`
- `GET /api/incidents`
- `GET /api/incidents/{id}`

## Response APIs
- `POST /api/incidents/{id}/police`
- `POST /api/incidents/{id}/ambulance`
- `POST /api/incidents/{id}/hospital`
- `POST /api/incidents/{id}/traffic`
- `PATCH /api/incidents/{id}/response`
- `POST /api/incidents/{id}/resolve`

## Response Statuses

### Incident
`REPORTED`, `CONFIRMED`, `RESPONDING`, `RESOLVED`

### Police
`PENDING`, `DISPATCHED`, `ARRIVED`

### Ambulance
`NOT_REQUIRED`, `REQUESTED`, `DISPATCHED`, `EN_ROUTE`, `ARRIVED`

### Hospital
`NOT_REQUIRED`, `NOTIFIED`, `ACCEPTED`

### Traffic
`NORMAL`, `BLOCKED`, `DIVERSION_INITIATED`

## Nearby Facilities
Use mock/static emergency facility data.

Do not build real hospital or ambulance integrations.

## Timeline
Every major action should create a timeline event.

Example:
```text
10:32 - Accident reported
10:33 - Incident confirmed
10:34 - Police dispatched
10:35 - Ambulance requested
10:36 - Hospital notified
10:38 - Traffic diversion initiated
```

## Dashboard Data
The backend must provide enough information for the response dashboard to show:
- incident ID
- location
- priority
- injuries
- vehicles
- road blockage
- police status
- ambulance status
- hospital status
- traffic status
- timeline
- original transcript

## Definition of Done
POST incident -> Incident stored -> Response actions -> Statuses updated -> Timeline updated -> Dashboard can display everything.

## Suggested Commits
- `feat(db): add incident model`
- `feat(api): add incident endpoints`
- `feat(response): add police dispatch`
- `feat(response): add ambulance workflow`
- `feat(response): add hospital notification`
- `feat(timeline): add incident events`
