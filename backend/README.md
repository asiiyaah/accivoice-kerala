# AcciVoice Kerala Backend

FastAPI backend for the AcciVoice Kerala road accident reporting demo. The backend accepts a witness confirmed incident from the separately developed voice and frontend layers, stores it, and simulates police, ambulance, hospital, and traffic response updates. No emergency service integration is performed.

## Architecture

- `app/main.py` creates the FastAPI app, CORS configuration, and startup database initialization.
- `app/routes/` exposes incident, response, and nearby facility endpoints.
- `app/models/` stores incidents and their timeline events with SQLAlchemy.
- `app/schemas/` validates the shared incident contract and response status values.
- `app/services/location_service.py` sorts static demo facilities by Haversine distance.
- `data/emergency_facilities.json` contains mock facilities around Kakkanad, Edappally, Aluva, Palarivattom, and Vyttila.

## Requirements and setup

Python 3.11 or newer is supported. The implementation was checked with Python 3.11. In Windows PowerShell:

```powershell
cd backend
python --version
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

If PowerShell blocks activation, use `Set-ExecutionPolicy -Scope Process Bypass` for that terminal and activate again. The `.venv` directory and `.env` file are ignored by Git.

## Configuration and run

SQLite is used for local development, with `sqlite:///./accivoice.db` as the default. PostgreSQL is used for production deployment on Render. `DATABASE_URL` controls the database connection, so the same SQLAlchemy models and application work with both databases. Copy `.env.example` to `.env` for local development; Render supplies the production PostgreSQL connection URL through its `DATABASE_URL` environment variable. Do not hard-code a production connection URL. Start from the `backend` directory:

```powershell
.\.venv\Scripts\Activate.ps1
uvicorn app.main:app --reload
```

Open `http://127.0.0.1:8000/docs` for interactive API documentation. CORS allows the common local development origins on ports 3000 and 5173; configure `CORS_ORIGINS` as a comma-separated list if needed.

## API

### Analyze a witness transcript

`POST /api/analyze` accepts transcript text only. Wispr Flow or another client performs speech-to-text; the backend does not receive audio and does not create or persist an incident.

Example request:

```json
{
  "transcript": "Bike accident near Kakkanad. Rider injured. Road blocked."
}
```

Example response:

```json
{
  "transcript": "Bike accident near Kakkanad. Rider injured. Road blocked.",
  "location": "Kakkanad",
  "vehicles": ["bike"],
  "injury_reported": true,
  "road_blocked": true,
  "priority": "HIGH",
  "language": "English",
  "missing_fields": [],
  "uncertain_fields": []
}
```

The response includes the required citizen UI fields (`transcript`, `location`, `vehicles`, `injury_reported`, `road_blocked`, and `priority`) plus `language`, `missing_fields`, and `uncertain_fields`. An unclear or generic location such as “the junction” is `null`; no location or coordinates are invented. Vehicle values are lowercase. The shared Member 2 contract uses boolean injury and blockage fields, so unreported or uncertain facts remain `false` in those fields; check `missing_fields` and `uncertain_fields` before presenting those values as confirmed denials. The arrays distinguish an explicit denial from an omitted or ambiguous statement without changing the shared booleans.

Corrections can be appended to the transcript using `Correction from witness:`. Multiple correction blocks are accepted, and later recognized corrections override earlier values. The `transcript` in the response remains the full original input, including correction text.

For clients that keep the extraction result separately, the same endpoint also accepts an optional structured-correction mode. It requires both the original `extracted` response and a `corrections` object, and the transcript must match the one in the extracted response:

```json
{
  "transcript": "Bike accident near Kakkanad. Rider injured.",
  "extracted": {
    "transcript": "Bike accident near Kakkanad. Rider injured.",
    "location": "Kakkanad",
    "vehicles": ["bike"],
    "injury_reported": true,
    "road_blocked": false,
    "priority": "HIGH",
    "language": "English",
    "missing_fields": ["road_blocked"],
    "uncertain_fields": []
  },
  "corrections": {
    "location": "Edappally",
    "injury_reported": false
  }
}
```

Only supplied fields are changed. Allowed vehicle values are `bike`, `scooter`, `car`, `bus`, `lorry`, `auto`, `bicycle`, and `pedestrian`; common aliases such as `motorcycle` and `truck` normalize to `bike` and `lorry`. Invalid types, unknown vehicle values, empty corrections, or a mismatched transcript return HTTP 422. The endpoint applies this correction to the supplied analysis without rerunning extraction, preserves the transcript, updates missing/uncertain markers, and recalculates priority. This optional request extension is provisional until Member 2 confirms the frontend will consume it. The existing transcript-only request and appended correction-block flow remain supported.

This repository currently uses a deterministic mock extractor. It recognizes a small set of English, Manglish, and Malayalam words and patterns; it is not an LLM and should not be treated as broad language understanding. No AI provider, model, or API key has been selected. The mock keeps the route usable for local integration while the team decides whether to add a provider.

Priority rules are intentionally simple and unvalidated: explicit immediate danger reports such as unconsciousness, not breathing, severe bleeding, or being trapped are `CRITICAL`; otherwise reported injury or road blockage is `HIGH`; all other reports are `MEDIUM`. These values describe reported urgency, not a medical diagnosis.

When corrections change injury or blockage fields, priority is recalculated from the corrected values and the original transcript's explicit critical-emergency cues. Multiple noncritical risk indicators remain `HIGH`, consistent with the shared citizen contract's Day 1 example.

Blank or whitespace-only transcripts and invalid request bodies return HTTP 422 with FastAPI validation details. Unexpected extraction errors return HTTP 500 with a generic detail message. The OpenAPI request and response schemas and examples are available at `http://127.0.0.1:8000/docs`.

#### Manual Wispr Flow check

1. Start the backend using the run command below.
2. Open the citizen report text field and activate Wispr Flow.
3. Speak a short report in Malayalam, Manglish, or English and check that the transcript appears in the field.
4. Send that text as JSON to `POST http://127.0.0.1:8000/api/analyze`.
5. Confirm the response preserves the text and shows the extracted fields. Use manual typing if Wispr Flow is unavailable.

Wispr Flow was not available for an end-to-end dictation test in this environment. This workflow does not imply direct audio processing by FastAPI.

### Citizen and incident handoff

The configured CORS origins include `http://localhost:3000`, and the expected frontend API base URL is `http://localhost:8000`. The frontend should call `POST /api/analyze`, show `missing_fields` and `uncertain_fields` during review, then submit only after witness confirmation to `POST /api/incidents`. Analysis does not persist an incident.

The current repository's `IncidentCreate` model requires numeric `latitude` and `longitude`, while the earlier team agreement said those fields may be null. The frontend and incident handoff cannot be verified until Member 3 reconciles that contract. In the current code, the corrected analysis can be sent to `POST /api/incidents` when the caller has valid coordinates; do not invent coordinates when they are unavailable.

The frontend source files currently contain no implementation or package manifest, so no frontend-to-backend browser integration has been run. Once Member 2's app is pushed, set `NEXT_PUBLIC_USE_MOCK=false` and `NEXT_PUBLIC_API_URL=http://localhost:8000` as agreed, then run the citizen-side flow and verify CORS in a browser.

All JSON status values are uppercase. Invalid fields and status values return HTTP 422. Unknown incident IDs return HTTP 404. Responses include incident timestamps and a chronological `timeline`.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/health` | Service health |
| POST | `/api/incidents` | Create a confirmed incident |
| GET | `/api/incidents?status=RESPONDING&priority=HIGH` | List and filter newest first |
| GET | `/api/incidents/{id}` | Incident details and timeline |
| POST | `/api/incidents/{id}/police` | Update police status |
| POST | `/api/incidents/{id}/ambulance` | Update ambulance status |
| POST | `/api/incidents/{id}/hospital` | Update hospital status |
| POST | `/api/incidents/{id}/traffic` | Update traffic status |
| PATCH | `/api/incidents/{id}/response` | Update multiple response statuses |
| POST | `/api/incidents/{id}/voice-update` | Apply AI parsed officer voice update |
| POST | `/api/incidents/{id}/resolve` | Resolve an incident |
| GET | `/api/facilities/nearby?latitude=10.01&longitude=76.35&radius_km=25&type=hospital` | Find nearest mock facilities |

Incident creation accepts `transcript`, `location`, `latitude`, `longitude`, `vehicles`, `injury_reported`, `road_blocked`, and `priority`. Priority values are `LOW`, `MEDIUM`, `HIGH`, and `CRITICAL`. A created incident starts as `REPORTED`; its ID is generated as `ACC-1001`, `ACC-1002`, and so on.

Example requests from PowerShell:

```powershell
$incident = Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/api/incidents `
  -ContentType 'application/json' `
  -Body '{"transcript":"Bike and car collision","location":"Kakkanad Junction","latitude":10.0123,"longitude":76.3567,"vehicles":["bike","car"],"injury_reported":true,"road_blocked":true,"priority":"HIGH"}'

$id = $incident.id
Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8000/api/incidents/$id/police" `
  -ContentType 'application/json' -Body '{"status":"DISPATCHED","message":"Two officers dispatched"}'

Invoke-RestMethod -Method Patch -Uri "http://127.0.0.1:8000/api/incidents/$id/response" `
  -ContentType 'application/json' -Body '{"ambulance_status":"REQUESTED","traffic_status":"DIVERSION_INITIATED"}'
```

Police, ambulance, hospital, and traffic request bodies use `status`; hospital may also include `hospital_name`. The combined update accepts any subset of `police_status`, `ambulance_status`, `hospital_status`, and `traffic_status`. The voice update accepts a `transcript` plus any status fields already extracted by the AI layer. This backend does not perform NLP. Repeating a status does not create duplicate timeline events. Police response moves a non-resolved incident to `RESPONDING`; resolution sets `RESOLVED`.

## Database and development

SQLAlchemy creates the database tables at app startup for both SQLite and PostgreSQL. The incident table stores `vehicles` as JSON; `incident_events` stores each state change. This demo uses automatic table creation and does not use migrations. Response workflows are simulated and are not connected to emergency dispatch systems.

Run the test suite from `backend`:

```powershell
pytest
```

The tests exercise health, incident CRUD and filters, each response workflow, combined and voice updates, validation, timeline deduplication, facility lookup, and resolution.
