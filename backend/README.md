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

## Authentication and roles

The reporting flow is guest-first: a witness can submit an incident and contact details without creating an account. A Reporter contact record is created or reused, then associated with the Incident. A login account is optional and can be created later from the secure link in the confirmation email. Reporter contact identity and User login identity remain separate; knowing an email, phone number, or incident ID never grants tracking access.

All auth settings come from the environment. `JWT_SECRET_KEY` must be at least 32 characters; replace the local example with a securely generated secret in production. `JWT_ALGORITHM` defaults to `HS256`, and `JWT_ACCESS_TOKEN_EXPIRE_MINUTES` defaults to 60. Render should provide a strong `JWT_SECRET_KEY` as a separate environment variable from `DATABASE_URL`.

Public registration creates `REPORTER` accounts only. The `POLICE` role is assigned only by the local seed command or an administrator-managed database process; clients cannot select a role during registration. Passwords use Argon2 hashes, and hashes are never returned by the API.

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | Public | Create a reporter account and receive a token |
| POST | `/api/auth/login` | Public | Verify credentials and receive a token |
| GET | `/api/auth/me` | Authenticated | Return the current user's public profile |
| POST | `/api/auth/claim` | Public or matching authenticated reporter | Create/link an account from a one time incident claim token |
| POST | `/api/incidents` | Public; optional reporter token | Submit a guest or signed in incident |
| GET | `/api/me/incidents` | REPORTER | List incidents explicitly claimed by this account |
| GET | `/api/me/incidents/{id}` | REPORTER | Read progress for one claimed incident |
| POST | `/api/analyze` | REPORTER | AI handoff only; no incident is created |
| GET | `/api/incidents` | POLICE | Response dashboard list |
| GET | `/api/incidents/{id}` | POLICE or claiming REPORTER | Full police detail or safe reporter progress |
| POST/PATCH | `/api/incidents/{id}/...` | POLICE | Manage response, voice updates, and resolution |

### Guest report and account claim

Submit the confirmed report without an `Authorization` header. Contact details are required; `reporter_id`, incident statuses, and timeline fields are rejected because the backend assigns them:

```powershell
$incident = Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/api/incidents `
  -ContentType 'application/json' `
  -Body '{"name":"Akhil","phone":"+919876543210","email":"akhil@example.com","transcript":"Bike and car collision near Kakkanad","location":"Kakkanad Junction","latitude":10.0123,"longitude":76.3567,"vehicles":["bike","car"],"injury_reported":true,"road_blocked":true,"priority":"HIGH"}'
```

The response contains only incident progress fields and the incident ID. The confirmation email contains the incident ID, current status, and a single use, 256 bit random account claim token. Only its SHA-256 digest is stored. Tokens expire after `REPORTER_CLAIM_TOKEN_EXPIRE_MINUTES` (24 hours by default), are single use, and are sent in a URL fragment so browsers do not send the token in HTTP request paths or referrers.

After the frontend reads the `claim_token` fragment from the email link, it can create an account with:

```http
POST /api/auth/claim
Content-Type: application/json

{"claim_token":"<token-from-email-link>","name":"Akhil","password":"a-strong-password"}
```

This creates a `REPORTER` User and links the Reporter record. If an account already exists for that email, the reporter must log in with that account and retry the claim request with its Bearer token; the token plus the authenticated account are both required to link it. Claiming only an incident ID or matching contact details is not supported. The returned JWT can then access `/api/me/incidents`.

An authenticated reporter submitting an incident with their own account email is linked immediately. For guest submissions, an existing account with the same email does not gain access until the claim token is used. Repeated guest reports reuse a matching Reporter record where possible, but each incident has its own claim token.

### Reporter progress and privacy

Reporter tracking responses contain only incident ID, location, priority, current status, police/ambulance/hospital/traffic status, event names and timestamps, and incident timestamps. They omit the transcript, reporter contact fields, coordinates, vehicle list, injury flag, and free form timeline messages. No patient name, medical condition, diagnosis, treatment, or medical record fields are included. Police endpoints retain their existing full incident response shape.

### Confirmation email configuration

`EMAIL_MODE=mock` is the local default. The mock captures messages in memory for development/tests and does not send external mail or print claim tokens. To deliver real messages, configure `EMAIL_MODE=smtp`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM_EMAIL`, and, when required by the provider, `SMTP_USERNAME` and `SMTP_PASSWORD`; STARTTLS is enabled by default. Configure `PUBLIC_APP_URL` for the frontend claim link. Provider credentials belong in environment variables, never source control. Email delivery is attempted only after the report commits; a mail failure is logged without the token and does not undo the incident.

Register a reporter:

```powershell
$reporter = Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/api/auth/register `
  -ContentType 'application/json' `
  -Body '{"name":"Test Reporter","email":"reporter@example.com","password":"password123"}'
```

Login and use the returned JWT as a Bearer token:

```powershell
$login = Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/api/auth/login `
  -ContentType 'application/json' `
  -Body '{"email":"reporter@example.com","password":"password123"}'
$headers = @{ Authorization = "Bearer $($login.access_token)" }
Invoke-RestMethod -Uri http://127.0.0.1:8000/api/auth/me -Headers $headers
```

`REPORTER` users can read incidents explicitly linked through account creation or a valid claim. Guest incident creation does not require a token. `POLICE` users can list all incidents, read any incident, and manage police, ambulance, hospital, traffic, voice-update, and resolution endpoints. Protected calls without a valid token return 401; authenticated users with the wrong role receive 403. The incident request schema rejects client-supplied `reporter_id` and backend-controlled response fields.

The `/api/analyze` route is protected for reporters. It extracts structured fields from transcript text without creating an incident; speech-to-text remains a client-side responsibility.

For local demos, seed one police account using environment-configured credentials. From `backend` in PowerShell:

```powershell
$env:DEMO_POLICE_PASSWORD = 'PoliceDemo123!'
python -m app.seed_demo_police
```

This creates `police@accivoice.demo` / `Demo Police Officer` with the password supplied in that shell. These example credentials are for local demos only. The password is not stored in source code or `.env.example`; production police access must be provisioned securely.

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

The response includes the required citizen UI fields (`transcript`, `location`, `vehicles`, `injury_reported`, `road_blocked`, and `priority`) plus `language`, `missing_fields`, and `uncertain_fields`. An unclear location is `null`; no location or coordinates are invented. Vehicle values are lowercase. For compatibility with the citizen UI, unreported injury and road blockage are returned as `false`; `missing_fields` marks fields that were not stated, and `uncertain_fields` marks statements the deterministic rules could not resolve.

Corrections can be appended to the transcript using `Correction from witness:`. Multiple correction blocks are accepted, and later recognized corrections override earlier values. The `transcript` in the response remains the full original input, including correction text.

This repository currently uses a deterministic mock extractor. It recognizes a small set of English, Manglish, and Malayalam words and patterns; it is not an LLM and should not be treated as broad language understanding. No AI provider, model, or API key has been selected. The mock keeps the route usable for local integration while the team decides whether to add a provider.

Priority rules are intentionally simple and unvalidated: explicit immediate danger reports such as unconsciousness, not breathing, severe bleeding, or being trapped are `CRITICAL`; otherwise reported injury or road blockage is `HIGH`; all other reports are `MEDIUM`. These values describe reported urgency, not a medical diagnosis.

Blank or whitespace-only transcripts and invalid request bodies return HTTP 422 with FastAPI validation details. Unexpected extraction errors return HTTP 500 with a generic detail message. The OpenAPI request and response schemas and examples are available at `http://127.0.0.1:8000/docs`.

#### Manual Wispr Flow check

1. Start the backend using the run command below.
2. Open the citizen report text field and activate Wispr Flow.
3. Speak a short report in Malayalam, Manglish, or English and check that the transcript appears in the field.
4. Send that text as JSON to `POST http://127.0.0.1:8000/api/analyze`.
5. Confirm the response preserves the text and shows the extracted fields. Use manual typing if Wispr Flow is unavailable.

Wispr Flow was not available for an end-to-end dictation test in this environment. This workflow does not imply direct audio processing by FastAPI.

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

Incident creation accepts `name`, `phone`, `email`, `transcript`, `location`, `latitude`, `longitude`, `vehicles`, `injury_reported`, `road_blocked`, and `priority`. Priority values are `LOW`, `MEDIUM`, `HIGH`, and `CRITICAL`. A created incident starts as `REPORTED`; its ID is generated as `ACC-1001`, `ACC-1002`, and so on. Reporter-facing create and tracking responses use the progress-only schema.

Example requests from PowerShell:

```powershell
$incident = Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/api/incidents `
  -ContentType 'application/json' `
  -Body '{"name":"Akhil","phone":"+919876543210","email":"akhil@example.com","transcript":"Bike and car collision","location":"Kakkanad Junction","latitude":10.0123,"longitude":76.3567,"vehicles":["bike","car"],"injury_reported":true,"road_blocked":true,"priority":"HIGH"}'

$id = $incident.incident_id
Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8000/api/incidents/$id/police" `
  -ContentType 'application/json' -Body '{"status":"DISPATCHED","message":"Two officers dispatched"}'

Invoke-RestMethod -Method Patch -Uri "http://127.0.0.1:8000/api/incidents/$id/response" `
  -ContentType 'application/json' -Body '{"ambulance_status":"REQUESTED","traffic_status":"DIVERSION_INITIATED"}'
```

Police, ambulance, hospital, and traffic request bodies use `status`; hospital may also include `hospital_name`. The combined update accepts any subset of `police_status`, `ambulance_status`, `hospital_status`, and `traffic_status`. The voice update accepts a `transcript` plus any status fields already extracted by the AI layer. This backend does not perform NLP. Repeating a status does not create duplicate timeline events. Police response moves a non-resolved incident to `RESPONDING`; resolution sets `RESOLVED`.

## Database and development

SQLAlchemy creates the database tables at app startup for both SQLite and PostgreSQL. The incident table stores `vehicles` as JSON; `incident_events` stores each state change. Existing prototype SQLite databases receive the nullable `reporter_id` column when the app initializes. This demo uses automatic table creation and a small additive compatibility update; it does not use a migration framework. Response workflows are simulated and are not connected to emergency dispatch systems.

Run the test suite from `backend`:

```powershell
pytest
```

The tests exercise health, incident CRUD and filters, each response workflow, combined and voice updates, validation, timeline deduplication, facility lookup, and resolution.
