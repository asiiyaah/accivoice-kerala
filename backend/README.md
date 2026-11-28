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

Python 3.11 or newer is supported; the project environment is Python 3.14.0. In Windows PowerShell:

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

All auth settings come from the environment. `JWT_SECRET_KEY` must be at least 32 characters; replace the local example with a securely generated secret in production. `JWT_ALGORITHM` defaults to `HS256`, and `JWT_ACCESS_TOKEN_EXPIRE_MINUTES` defaults to 60. Render should provide a strong `JWT_SECRET_KEY` as a separate environment variable from `DATABASE_URL`.

Public registration creates `REPORTER` accounts only. The `POLICE` role is assigned only by the local seed command or an administrator-managed database process; clients cannot select a role during registration. Passwords use Argon2 hashes, and hashes are never returned by the API.

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | Public | Create a reporter account and receive a token |
| POST | `/api/auth/login` | Public | Verify credentials and receive a token |
| GET | `/api/auth/me` | Authenticated | Return the current user's public profile |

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

`REPORTER` users can submit incidents, read incidents they reported, and call the `/api/analyze` handoff. `POLICE` users can list the dashboard incidents, read any incident, and manage police, ambulance, hospital, traffic, voice-update, and resolution endpoints. Unauthorized calls return 401; authenticated users with the wrong role receive 403. Incident creation assigns `reporter_id` from the authenticated user; the request schema rejects a client-supplied `reporter_id`.

The `/api/analyze` route is protected for reporters. Transcript extraction belongs to the separate AI/voice implementation and currently returns 501 until that service is connected.

For local demos, seed one police account using environment-configured credentials. From `backend` in PowerShell:

```powershell
$env:DEMO_POLICE_PASSWORD = 'PoliceDemo123!'
python -m app.seed_demo_police
```

This creates `police@accivoice.demo` / `Demo Police Officer` with the password supplied in that shell. These example credentials are for local demos only. The password is not stored in source code or `.env.example`; production police access must be provisioned securely.

## API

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

SQLAlchemy creates the database tables at app startup for both SQLite and PostgreSQL. The incident table stores `vehicles` as JSON; `incident_events` stores each state change. Existing prototype SQLite databases receive the nullable `reporter_id` column when the app initializes. This demo uses automatic table creation and a small additive compatibility update; it does not use a migration framework. Response workflows are simulated and are not connected to emergency dispatch systems.

Run the test suite from `backend`:

```powershell
pytest
```

The tests exercise health, incident CRUD and filters, each response workflow, combined and voice updates, validation, timeline deduplication, facility lookup, and resolution.
