# AcciVoice Kerala Backend

FastAPI backend for the AcciVoice Kerala road accident reporting demo. The backend accepts a witness confirmed incident from the separately developed voice and frontend layers, stores it, and simulates police, ambulance, hospital, and traffic response updates. No emergency service integration is performed.

## Architecture

- `app/main.py` creates the FastAPI app, CORS configuration, and validates database readiness at startup.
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

The backend uses Supabase PostgreSQL for local development and production. `DATABASE_URL` is required and controls the SQLAlchemy database connection; copy `.env.example` to `.env` and set it to the PostgreSQL connection URL shown in the Supabase dashboard's **Connect** dialog. Do not construct or commit that credential. The backend uses the same SQLAlchemy models against PostgreSQL and manages schema changes with Alembic. The current backend connection uses Supabase's shared **Session pooler** on port `5432`, appropriate for a persistent backend that needs IPv4; use a direct connection when the runtime has IPv6. Supabase connections require SSL: the engine adds `sslmode=require` when the supplied Supabase URL omits an SSL mode and preserves stronger `verify-ca`/`verify-full` settings. The app uses FastAPI → SQLAlchemy → PostgreSQL, not the Supabase Data API.

Keep the Supabase settings distinct: `DATABASE_URL` is the PostgreSQL database connection; `SUPABASE_URL` and the frontend's `NEXT_PUBLIC_SUPABASE_ANON_KEY` are for Supabase Auth; `SUPABASE_SERVICE_ROLE_KEY` is a backend-only secret used for controlled staff provisioning. Never expose or document real credentials.

Schema changes are versioned with Alembic. A fresh database must be migrated before the API is started. From the `backend` directory, run migrations locally with:

```powershell
.\.venv\Scripts\Activate.ps1
alembic upgrade head
```

Run the same `alembic upgrade head` command as a one-off deployment/release step before deploying the new application version. Application startup does not run migrations; it checks that the current Alembic revision is installed and fails with an instruction if it is not. Keep migration history intact and back up databases before applying schema changes.

After the configured Supabase PostgreSQL database is migrated, start the backend from the `backend` directory:

```powershell
.\.venv\Scripts\Activate.ps1
uvicorn app.main:app --reload
```

Open `http://127.0.0.1:8000/docs` for interactive API documentation. CORS allows the common local development origins on ports 3000 and 5173; configure `CORS_ORIGINS` as a comma-separated list if needed.

## Docker

The default `docker compose up --build` demo starts only the frontend in its existing mock mode and needs no `.env` file. To run the backend with Docker, use the optional `live` profile and provide a root `.env` with `DATABASE_URL` for external Supabase PostgreSQL and `SUPABASE_URL` for Auth as needed. Docker Compose does not create a database. The backend image includes the migrations and required `data/emergency_facilities.json` file. Frontend `NEXT_PUBLIC_*` settings are public build-time configuration; never put database credentials or backend keys in them.

Apply schema migrations separately before starting the application; container startup does not run them:

```bash
docker compose --profile live run --rm --entrypoint alembic backend upgrade head
docker compose --profile live up --build
```

With the `live` profile, the app is available at `http://localhost:3000`, and the API at `http://localhost:8000`. The browser-facing `NEXT_PUBLIC_API_URL` defaults to `http://localhost:8000`. Rebuild the frontend after changing any `NEXT_PUBLIC_*` value because Next.js embeds those values into its production bundle.

## Authentication and roles

The reporting flow is guest-first: a witness can submit an incident and contact details without creating an account. A Reporter contact record is created or reused, then associated with the Incident. A login account is optional and can be created later from the secure link in the confirmation email. Reporter contact identity and User login identity remain separate; knowing an email, phone number, or incident ID never grants tracking access.

Supabase Auth owns authentication and password storage. Set backend `SUPABASE_URL` to the Supabase project's HTTPS URL; access tokens are verified against `{SUPABASE_URL}/auth/v1/.well-known/jwks.json`, with issuer `{SUPABASE_URL}/auth/v1` and audience `authenticated`. Only legacy HS256 projects need backend-only `SUPABASE_JWT_SECRET`. `SUPABASE_SERVICE_ROLE_KEY` is backend-only and required for staff create/update/link operations and seed scripts. Never put it in a frontend environment variable. Frontend live mode needs the public `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` values. Configure Supabase Auth's **Site URL** to the frontend origin and add allowed redirect URLs for local and production frontend origins. The current client does not override `emailRedirectTo`. No Supabase key is required in mock mode.

The backend keeps its `users` table as the application profile and authorization source. Its unique nullable `auth_user_id` maps the verified Supabase UUID to `REPORTER`, `POLICE`, `HOSPITAL`, or `ADMIN`; role, hospital association and active status remain database-controlled. New profiles have no local password hash. Legacy hashes are retained during migration but are no longer accepted for login. Public reporter profile bootstrap cannot select a role and refuses to link an unassociated account by matching email alone. Staff identities are created through the server-side admin API during controlled provisioning. Hospital users belong to exactly one Hospital; all other roles have no `hospital_id`.

### Roles and hospital response workflow

```text
REPORTER ── report and track own progress ──┐
POLICE ──── police and traffic response ────┼── INCIDENT ── timeline
HOSPITAL ── acceptance and ambulance flow ──┘
ADMIN ───── hospital and hospital-user management
```

Incident coordinates are the source for hospital lookup; the location label is stored for display, and the reporter never selects a hospital. The backend finds the nearest active hospital with valid coordinates using approximate straight-line Haversine distance. If coordinates are missing, no eligible hospital exists, or lookup fails, the incident is still saved with `hospital_id=null` and `hospital_status=PENDING`. When assigned, guest-report and reporter-tracking responses include a safe hospital summary and approximate distance, and timeline events record assignment and notification. Hospitals can accept or decline; a decline automatically reassigns the incident to the next nearest active hospital that has not already declined it. If none is available, the assignment clears and the incident returns to `PENDING`. Acceptance enables the ordered ambulance states `REQUESTED → DISPATCHED → EN_ROUTE → ARRIVED`. Each transition is recorded with its actor role and ID. Reporter progress shows event names and timestamps only; it omits event messages and incident medical details.

Only `POLICE` can update police and traffic states or resolve incidents. Only the hospital assigned to an incident can accept, decline, or update its ambulance state. Police update routes for hospital and ambulance states return HTTP 403. Hospital users cannot access `/api/admin/*` or incidents assigned to another hospital. `ADMIN` can view the global incident dashboard and manage hospitals and hospital users.

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | Authenticated Supabase identity | Create the reporter application profile |
| POST | `/api/auth/login` | Removed | Sign in through Supabase Auth |
| GET | `/api/auth/me` | Authenticated | Return public profile, including `hospital_name` for hospital users |
| POST | `/api/auth/claim/details` | Public with a valid claim token | Return the email/name associated with a one time claim link |
| POST | `/api/auth/claim` | Matching authenticated reporter | Link a guest report to the reporter application account |
| POST | `/api/admin/hospitals` | ADMIN, DISTRICT_ADMIN (own district) | Create a hospital |
| GET/PATCH | `/api/admin/hospitals/{hospital_id}` | ADMIN, DISTRICT_ADMIN (own district) | View or update hospital details and active state |
| GET | `/api/admin/hospitals?district=EKM` | ADMIN, DISTRICT_ADMIN (own district) | List hospitals |
| POST | `/api/admin/hospitals/{hospital_id}/users` | ADMIN, DISTRICT_ADMIN (own district) | Provision a hospital account |
| GET | `/api/admin/hospitals/{hospital_id}/users` | ADMIN, DISTRICT_ADMIN (own district) | List staff assigned to a hospital |
| PATCH | `/api/admin/users/{user_id}` | ADMIN, DISTRICT_ADMIN (own district) | Update/deactivate a hospital account |
| POST | `/api/admin/users/{user_id}/link-identity` | ADMIN | Link an existing staff profile to its email-confirmed Supabase identity |
| GET/POST | `/api/admin/district-admins` | ADMIN | List or create district admins |
| PATCH | `/api/admin/district-admins/{user_id}` | ADMIN | Rename, move district, reset password, activate/deactivate |
| GET | `/api/admin/audit-log?district=EKM&limit=100` | ADMIN, DISTRICT_ADMIN (own district) | Administrative changes, newest first |
| GET | `/api/districts` | Public | Kerala's 14 districts (code, name, headquarters) |
| POST | `/api/incidents` | Public; optional reporter token | Submit a guest or signed in incident |
| GET | `/api/incidents/{id}/guest-tracking` | Public with incident-scoped tracking token | Read safe operational status and public timeline |
| GET | `/api/me/incidents` | REPORTER | List incidents explicitly claimed by this account |
| GET | `/api/me/incidents/{id}` | REPORTER | Read progress for one claimed incident |
| POST | `/api/analyze` | Public | Analyze transcript text; no incident is created |
| GET | `/api/incidents` | POLICE or ADMIN | Response dashboard list |
| GET | `/api/incidents/{id}` | POLICE/ADMIN or claiming REPORTER | Full responder detail or safe reporter progress |
| GET | `/api/hospital/incidents` | HOSPITAL | List only incidents assigned to the user's hospital |
| GET | `/api/hospital/incidents/{id}` | HOSPITAL | Read one incident assigned to the user's hospital |
| POST | `/api/hospital/incidents/{id}/accept` or `/decline` | HOSPITAL | Accept or decline hospital notification |
| POST | `/api/hospital/incidents/{id}/ambulance/{action}` | HOSPITAL | Request, dispatch, mark en-route, or arrival |
| POST/PATCH | `/api/incidents/{id}/...` | POLICE | Manage police and traffic response, voice updates, and resolution |

### Guest report and account claim

Submit the confirmed report without an `Authorization` header. Contact details are required; `reporter_id`, incident statuses, and timeline fields are rejected because the backend assigns them:

```powershell
$incident = Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/api/incidents `
  -ContentType 'application/json' `
  -Body '{"name":"Akhil","phone":"+919876543210","email":"akhil@example.com","transcript":"Bike and car collision near Kakkanad","location":"Kakkanad Junction","latitude":10.0123,"longitude":76.3567,"vehicles":["bike","car"],"injury_reported":true,"road_blocked":true,"priority":"HIGH"}'
```

The creation response contains safe progress fields and the incident ID, but no credential. The confirmation email has separate links for optional account claiming and guest live tracking. The single use, 256 bit account claim token is stored only as a SHA-256 digest; it expires after `REPORTER_CLAIM_TOKEN_EXPIRE_MINUTES` (24 hours by default).

Guest live tracking uses a separate server-generated 256 bit token. Its SHA-256 digest is stored in `guest_tracking_credentials`, separate from account claim records, and it expires after 30 days. The email link is `/track/{incident_id}#token=…`. The token is deliberately in the URL fragment: browsers do not send fragments in HTTP requests or referrers. The page removes it from the address bar after reading it and keeps it in memory, then sends it in the `X-Guest-Tracking-Token` request header. The API never returns either raw token and does not accept the incident ID alone. Missing, invalid, expired, and wrong-incident tokens all receive the same 404 response.

The emailed tracking link is a bearer credential: anyone who obtains it can read the limited operational view until it expires. Treat it like a private link and do not forward it. The fragment avoids normal HTTP access logs and referrer headers, but the recipient's browser must read it to call the API.

Example tracking request (send the token as a header, never as a query parameter):

```http
GET /api/incidents/ACC-1001/guest-tracking
X-Guest-Tracking-Token: <token-from-email-fragment>
```

The guest tracking endpoint is `GET /api/incidents/{incident_id}/guest-tracking`. It returns the incident ID, location, priority, operational statuses, assigned hospital name, timestamps, and a whitelist of generic public timeline events. It omits reporter contact details, transcript, injury/vehicle details, coordinates, internal notes, actor identity, and database IDs. The email explains that this view is account-free and does not show contact or medical information. Creating an account later remains optional and uses the separate claim link.

After the frontend reads the `claim_token` fragment from the email link, an unauthenticated guest can submit the token to `/api/auth/claim/details` to prefill the report email. The frontend creates the identity through Supabase Auth, then sends the same token with its Supabase bearer token to link the report:

```http
POST /api/auth/claim
Authorization: Bearer <supabase-access-token>
Content-Type: application/json

{"claim_token":"<token-from-email-link>"}
```

The verified Supabase identity must match the claim's email. This links the Reporter record to its application User; the same access token then authorizes `/api/me/incidents`. Claiming only an incident ID or matching contact details is not supported.

An authenticated reporter submitting an incident with their own account email is linked immediately and continues to use `/api/me/incidents`. For guest submissions, an existing account with the same email does not gain authenticated access until the claim token is used. Repeated guest reports reuse a matching Reporter record where possible, but every guest incident has separate account-claim and tracking credentials.

### Reporter progress and privacy

Reporter tracking responses contain only incident ID, location, priority, current status, police/ambulance/hospital/traffic status, event names and timestamps, and incident timestamps. Guest tracking additionally includes the assigned hospital name and generic messages from a fixed safe-event whitelist. Both omit the transcript, reporter contact fields, coordinates, vehicle list, injury flag, and free-form internal timeline messages. No patient name, medical condition, diagnosis, treatment, or medical record fields are included. Police endpoints retain their existing full incident response shape.

### Confirmation email configuration

`EMAIL_MODE=mock` is the local default. The mock captures reporter confirmations and assigned-hospital alerts in memory for development/tests; it does not send external mail or log credentials. To deliver real messages, configure `EMAIL_MODE=smtp`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM_EMAIL`, and, when required by the provider, `SMTP_USERNAME` and `SMTP_PASSWORD`; STARTTLS is enabled by default. Configure `PUBLIC_APP_URL` for reporter claim, guest tracking, and hospital sign-in links. The guest email contains the tracking credential only in its emailed fragment link; email delivery errors are logged without tokens. Hospital assignment emails contain the incident ID, reported location, priority, and approximate straight-line distance; they omit reporter contact details and transcript. A hospital must have an email address configured to receive the alert. Provider credentials belong in environment variables, never source control. Email delivery is attempted only after the report and assignment commit; a mail failure does not undo either record.

Create a reporter's application profile after Supabase Auth sign-up (the client first obtains a Supabase access token):

```powershell
$reporter = Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/api/auth/register `
  -Headers @{ Authorization = "Bearer $supabaseAccessToken" } `
  -ContentType 'application/json' `
  -Body '{"name":"Test Reporter"}'
```

Sign-in happens through Supabase Auth. Use its access token as a Bearer token for FastAPI:

```powershell
$headers = @{ Authorization = "Bearer $supabaseAccessToken" }
Invoke-RestMethod -Uri http://127.0.0.1:8000/api/auth/me -Headers $headers
```

`REPORTER` users can read incidents explicitly linked through account creation or a valid claim. Guest incident creation does not require a token. `POLICE` users can list/read all incidents and manage police, traffic, voice-update, and resolution workflows. `HOSPITAL` users can access only incidents assigned to their hospital and manage hospital acceptance and ambulance progression. Protected calls without a valid token return 401; authenticated users with the wrong role receive 403. The incident request schema rejects client-supplied `reporter_id`, `hospital_id`, and backend-controlled response fields.

The public `/api/analyze` route extracts structured fields from transcript text without creating an incident. This allows a guest witness to review the analysis before deciding whether to create an account. Speech-to-text remains a client-side responsibility.

For staff access, set a backend-only `SUPABASE_SERVICE_ROLE_KEY`, then seed police/admin identities using environment-configured credentials. From `backend` in PowerShell:

```powershell
$env:DEMO_POLICE_PASSWORD = 'PoliceDemo123!'
python -m app.seed_demo_police
```

This creates the configured demo police account. The password is supplied at runtime and is not stored in source code or `.env.example`.

To provision the first administrator, set `ADMIN_NAME`, `ADMIN_EMAIL`, and a strong `ADMIN_PASSWORD` in the environment, then run:

```powershell
python -m app.seed_admin
```

The seed is safe to repeat: it reports an existing ADMIN and refuses to take over an email assigned to another role. Sign in as ADMIN, create hospitals through `POST /api/admin/hospitals`, then create their users through `POST /api/admin/hospitals/{hospital_id}/users`. The API assigns `role=HOSPITAL` and `hospital_id`; credentials are never configured in source control.

### District administration

Administration is split by district; emergency routing is not.

- **ADMIN** (state level, a few named people) manages everything in every district and is
  the only role that creates and manages **DISTRICT_ADMIN** accounts.
- **DISTRICT_ADMIN** manages hospitals and hospital staff in its own district and can view
  (not act on) that district's incidents. Records in other districts answer 404, and a
  `district` query parameter can never widen its scope. It cannot dispatch, accept
  patients, manage police accounts or other district admins.
- Each hospital and incident has a `district` code (`EKM`, `KKD`, …). Incidents get it from
  their coordinates (nearest district headquarters — approximate near borders); hospitals
  take the admin's choice or derive it the same way. **Districts never affect routing:**
  an incident is always assigned to the nearest eligible hospital, whatever its district.
- Every administrative change is written to `audit_log` in the same transaction: actor,
  action, target, district and before/after values. Passwords are recorded only as
  `"changed"`.

Schema: Alembic revision `0003_district_admin_and_audit` adds the district columns and
`audit_log`, and fills in districts for existing hospitals and incidents. Run
`alembic upgrade head` once after pulling; the API refuses to start until the database is
at this revision.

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

The response includes the citizen UI fields (`transcript`, `location`, `vehicles`, `injury_reported`, `road_blocked`, and `priority`) plus `language`, `missing_fields`, and `uncertain_fields`. An unclear or generic location such as “the junction” is `null`; no location or coordinates are invented. Vehicle values are lowercase. Unreported or uncertain facts remain `false` in the boolean fields; use `missing_fields` and `uncertain_fields` to distinguish an explicit denial from omitted or ambiguous information.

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

Only supplied fields are changed. Allowed vehicle values are `bike`, `scooter`, `car`, `bus`, `lorry`, `auto`, `bicycle`, and `pedestrian`; common aliases such as `motorcycle` and `truck` normalize to `bike` and `lorry`. Invalid types, unknown vehicle values, empty corrections, or a mismatched transcript return HTTP 422. The endpoint applies corrections to the supplied analysis without rerunning extraction, preserves the transcript, updates missing/uncertain markers, and recalculates priority. The transcript-only request and appended correction-block flow remain supported.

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

The Next.js frontend is present in `../frontend`. For local live integration, set `NEXT_PUBLIC_USE_MOCK=false` and `NEXT_PUBLIC_API_URL=http://localhost:8000` in `frontend/.env.local`; set the backend CORS allowlist to include the frontend origin. Guest witnesses can call public `POST /api/analyze` with transcript text, review the returned fields, then submit a confirmed report to `POST /api/incidents`. Analysis does not persist an incident; speech-to-text remains client-side. Incident coordinates are optional, and the backend does not invent a location when coordinates are unavailable.

The frontend uses Supabase Auth for sign-up, sign-in, session renewal and logout; it sends Supabase access tokens to FastAPI. FastAPI verifies the signature, issuer, audience and expiry, then loads the matching application user so existing role-based authorization remains authoritative. `GET /api/auth/me` returns the safe app profile, including the assigned hospital name for hospital users. Admins can retrieve hospital staff from `GET /api/admin/hospitals/{hospital_id}/users`. Guest tracking remains public only with its incident-specific tracking token. If a hospital declines, the backend tries the next nearest eligible hospital and returns to `PENDING` when none remain. Browser maps use Google Maps when a restricted `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` is configured and OpenStreetMap otherwise. The current extraction service is deterministic text analysis, not an external AI provider.

All JSON status values are uppercase. Invalid fields and status values return HTTP 422. Unknown incident IDs return HTTP 404. Responses include incident timestamps and a chronological `timeline`.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/health` | Service health |
| POST | `/api/incidents` | Create a confirmed incident |
| GET | `/api/incidents?status=RESPONDING&priority=HIGH` | List and filter newest first |
| GET | `/api/incidents/{id}` | Incident details and timeline |
| POST | `/api/incidents/{id}/police` | Update police status |
| POST | `/api/incidents/{id}/traffic` | Update traffic status |
| PATCH | `/api/incidents/{id}/response` | Update police/traffic statuses |
| GET | `/api/hospital/incidents` | List incidents assigned to the current hospital |
| GET | `/api/hospital/incidents/{id}` | Read an assigned incident |
| POST | `/api/hospital/incidents/{id}/accept` | Accept hospital notification |
| POST | `/api/hospital/incidents/{id}/decline` | Decline hospital notification |
| POST | `/api/hospital/incidents/{id}/ambulance/{action}` | Hospital ambulance workflow (`request`, `dispatch`, `en-route`, `arrived`) |
| POST | `/api/incidents/{id}/voice-update` | Apply AI parsed officer voice update |
| POST | `/api/incidents/{id}/resolve` | Resolve an incident |
| GET | `/api/facilities/nearby?latitude=10.01&longitude=76.35&radius_km=25&type=hospital` | Find nearest mock facilities |

Incident creation accepts `name`, `phone`, `email`, `transcript`, `location`, optional `latitude` and `longitude`, `vehicles`, `injury_reported`, `road_blocked`, and `priority`. Priority values are `LOW`, `MEDIUM`, `HIGH`, and `CRITICAL`. A created incident starts as `REPORTED`; its ID is generated as `ACC-1001`, `ACC-1002`, and so on. Reporter-facing create and tracking responses use the progress-only schema, including the selected hospital's name, address, coordinates, and approximate straight-line distance when assigned. The response never includes hospital staff or user data.

Example requests from PowerShell:

```powershell
$incident = Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/api/incidents `
  -ContentType 'application/json' `
  -Body '{"name":"Akhil","phone":"+919876543210","email":"akhil@example.com","transcript":"Bike and car collision","location":"Kakkanad Junction","latitude":10.0123,"longitude":76.3567,"vehicles":["bike","car"],"injury_reported":true,"road_blocked":true,"priority":"HIGH"}'

$id = $incident.incident_id
Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8000/api/incidents/$id/police" `
  -ContentType 'application/json' -Body '{"status":"DISPATCHED","message":"Two officers dispatched"}'

Invoke-RestMethod -Method Patch -Uri "http://127.0.0.1:8000/api/incidents/$id/response" `
  -ContentType 'application/json' -Body '{"police_status":"DISPATCHED","traffic_status":"DIVERSION_INITIATED"}'
```

Police and traffic updates use `status`. The combined and voice updates accept police and traffic states; hospital and ambulance state changes use the hospital workflow endpoints. Police attempts to change hospital or ambulance state return HTTP 403. Repeating a state does not create duplicate timeline events. Police response moves a non-resolved incident to `RESPONDING`; resolution sets `RESOLVED`.

## Database and development

The initial Alembic revision creates the seven current ORM tables (`users`, `reporters`, `incidents`, `incident_events`, `hospitals`, `incident_claims`, and `guest_tracking_credentials`), their indexes, keys, check constraint, foreign-key cascades, and the PostgreSQL `incident_id_seq` sequence. Status fields remain strings and vehicle data remains JSON. Timestamp values are generated as timezone-aware UTC. Migrations create the schema in a fresh Supabase database; they do not import existing local application records. Response workflows remain simulated and are not connected to emergency dispatch systems.

Run the test suite from `backend`:

```powershell
pytest
```

The database-backed test suite requires `TEST_POSTGRESQL_URL` to point to a dedicated disposable PostgreSQL database that is separate from `DATABASE_URL`. Each database test creates and drops its own temporary schema. Do not point it at production. The tests exercise health, incident CRUD and filters, authorization across all roles, hospital assignment and isolation, hospital and ambulance transitions, admin hospital management, reporter privacy, PostgreSQL schema/migrations/constraints, analysis, and existing response workflows.
