# 🚨 AcciVoice Kerala

> **See an accident. Speak naturally. Get the right help moving.**

AcciVoice Kerala is a **voice-first accident reporting and emergency response prototype**.

A witness can describe an accident naturally in **Malayalam, Manglish, or English**. AcciVoice converts the speech into structured accident information, asks the witness to confirm the details, creates an incident, and starts a coordinated response workflow involving **police, ambulance, nearby hospital, and traffic response**.

The system is designed as a hackathon prototype. Emergency-service integrations are simulated using mock data and service logic.

---

## 🎯 Project Goal

The core idea is simple:

```text
Witness sees accident
        ↓
Speaks naturally
        ↓
Wispr Flow converts speech → text
        ↓
AI understands accident
        ↓
Witness confirms details
        ↓
Incident created
        ↓
Response workflow starts
        ↓
Police + Ambulance + Hospital + Traffic
        ↓
Live status + incident timeline
```

The witness should **not have to fill out a complicated accident form**.

---

# 🧩 Core Features

## 1. 🎙️ Voice Accident Reporting

The witness can speak naturally instead of manually entering an accident report.

Example:

> "Kakkanad junctioninte aduthu oru accident undayi. Bike-um car-um aanu. Bike rider injured aanu. Road block aanu."

Supported input:

- Malayalam
- Manglish
- English
- Mixed Malayalam + English

---

## 2. 📝 Speech-to-Text

Wispr Flow is used by the frontend to convert the witness's speech into text.

Example:

```text
Kakkanad junctioninte aduthu oru accident undayi.
Bike-um car-um aanu.
Bike rider injured aanu.
Road block aanu.
```

The original transcript is preserved.

---

# 3. 🤖 AI Accident Understanding

The backend receives the transcript and extracts structured information.

Example:

```json
{
  "location": "Kakkanad Junction",
  "vehicles": ["bike", "car"],
  "injury_reported": true,
  "road_blocked": true,
  "priority": "HIGH"
}
```

The system extracts:

- Location
- Vehicles involved
- Injury reported
- Road blockage
- Reported urgency / priority

Priority represents **reported urgency**, not medical diagnosis.

---

# 4. ✅ Witness Confirmation

The backend does not immediately create an incident from the AI output.

The frontend shows:

```text
Here's what I understood:

📍 Kakkanad Junction
🏍️ Bike + 🚗 Car
🩹 Injury reported
🚧 Road blocked
🔴 HIGH priority
```

The witness can:

```text
Confirm
```

or:

```text
Correct
```

Corrections can also be made through voice.

Only after confirmation is the incident created.

---

# 5. 🚨 Incident Creation

Once confirmed, the backend creates an incident.

Example:

```text
ACC-1024
```

Example incident:

```json
{
  "id": "ACC-1024",
  "location": "Kakkanad Junction",
  "vehicles": ["bike", "car"],
  "injury_reported": true,
  "road_blocked": true,
  "priority": "HIGH",
  "status": "REPORTED"
}
```

The original transcript is stored with the incident.

---

# 6. 👮 Police Response

The response dashboard receives the incident.

Example:

```text
🚨 HIGH PRIORITY INCIDENT

ACC-1024

📍 Kakkanad Junction
🏍️ Bike + 🚗 Car
🩹 Injury reported
🚧 Road blocked

Police:
PENDING
```

An officer can dispatch police units.

Status:

```text
PENDING
   ↓
DISPATCHED
   ↓
ARRIVED
```

---

# 7. 🚑 Ambulance Response

If an injury is reported, the system can start the ambulance workflow.

The backend identifies a nearby mock ambulance unit.

Example:

```text
🚑 Ambulance Unit 1
Distance: 2.4 km
Status: AVAILABLE
```

The response workflow becomes:

```text
REQUESTED
    ↓
DISPATCHED
    ↓
EN_ROUTE
    ↓
ARRIVED
```

Example:

```json
{
  "ambulance_status": "EN_ROUTE"
}
```

For the hackathon, ambulance dispatch is **simulated**. No real ambulance service is contacted.

---

# 8. 🏥 Nearby Hospital

The backend identifies a nearby hospital using the incident location.

Example:

```text
📍 Accident:
Kakkanad Junction

Nearby hospitals:

🏥 City Hospital
3.2 km

🏥 General Hospital
5.1 km
```

The response team can select a hospital.

The system then marks the hospital as notified:

```text
NOT_REQUIRED
     ↓
NOTIFIED
     ↓
ACCEPTED
```

Example:

```json
{
  "hospital_status": "NOTIFIED",
  "selected_hospital": "City Hospital"
}
```

Hospital communication is simulated for the prototype.

---

# 9. 🚧 Traffic Response

If the witness reports:

```text
road_blocked = true
```

the response system can flag traffic intervention.

Example:

```text
🚧 ROAD BLOCKAGE

Traffic diversion required

Status:
DIVERSION_INITIATED
```

Traffic response is simulated.

---

# 10. 🎙️ Officer Voice Updates

Response officers can update an incident using natural speech.

Example:

> "Two officers dispatched. Ambulance is en route. City Hospital has been notified. Traffic is being diverted."

The backend converts this into structured updates:

```json
{
  "police_status": "DISPATCHED",
  "ambulance_status": "EN_ROUTE",
  "hospital_status": "NOTIFIED",
  "traffic_status": "DIVERSION_INITIATED"
}
```

The incident is updated automatically.

---

# 11. 🕐 Incident Timeline

Every important response action is recorded.

Example:

```text
10:32 AM
🚨 Accident reported

10:33 AM
✅ Witness confirmed report

10:35 AM
👮 Police dispatched

10:36 AM
🚑 Ambulance dispatched

10:37 AM
🏥 Hospital notified

10:38 AM
🚑 Ambulance en route

10:39 AM
🚧 Traffic diversion initiated

10:48 AM
🚑 Ambulance arrived

10:50 AM
👮 Police arrived

11:15 AM
✅ Incident resolved
```

This creates a complete response history.

---

# 🏗️ Backend Architecture

```text
                    FRONTEND
                       │
                       │ Transcript
                       ▼
                ┌─────────────┐
                │   FastAPI   │
                └──────┬──────┘
                       │
          ┌────────────┴────────────┐
          ▼                         ▼
   AI Extraction                Database
          │                         │
          ▼                         │
    Accident JSON                   │
          │                         │
          └────────────┬────────────┘
                       ▼
                INCIDENT CREATED
                       │
                       ▼
                RESPONSE ENGINE
                       │
        ┌──────────────┼──────────────┐
        ▼              ▼              ▼
      POLICE        AMBULANCE       HOSPITAL
        │              │              │
        └──────────────┼──────────────┘
                       ▼
                TRAFFIC RESPONSE
                       │
                       ▼
                 TIMELINE
                       │
                       ▼
                  RESOLVED
```

---

# 📁 Project Structure

```text
backend/
│
├── app/
│   ├── __init__.py
│   ├── main.py
│   │
│   ├── config.py
│   ├── database.py
│   │
│   ├── models/
│   │   ├── __init__.py
│   │   └── incident.py
│   │
│   ├── schemas/
│   │   ├── __init__.py
│   │   ├── incident.py
│   │   └── response.py
│   │
│   ├── routes/
│   │   ├── __init__.py
│   │   ├── analyze.py
│   │   ├── incidents.py
│   │   └── response.py
│   │
│   └── services/
│       ├── __init__.py
│       ├── ai_extraction.py
│       ├── location_service.py
│       └── hospital_service.py
│
├── data/
│   └── emergency_facilities.json
│
├── .env.example
├── requirements.txt
└── README.md
```

---

# 🗄️ Main Incident Data

The central incident object contains:

```text
id
transcript

location
latitude
longitude

vehicles
injury_reported
road_blocked
priority

status

police_status
ambulance_status
hospital_status
traffic_status

selected_hospital
selected_ambulance

created_at
updated_at
```

All frontend and backend components should follow the same data contract.

---

# 🔌 API

## Analyze accident

```http
POST /api/analyze
```

Input:

```json
{
  "transcript": "Kakkanad junctioninte aduthu accident undayi..."
}
```

Output:

```json
{
  "location": "Kakkanad Junction",
  "vehicles": ["bike", "car"],
  "injury_reported": true,
  "road_blocked": true,
  "priority": "HIGH"
}
```

---

## Create incident

```http
POST /api/incidents
```

Creates a confirmed accident incident.

---

## List incidents

```http
GET /api/incidents
```

Returns incidents for the response dashboard.

---

## Get incident

```http
GET /api/incidents/{incident_id}
```

Returns complete incident information and timeline.

---

## Police dispatch

```http
POST /api/incidents/{incident_id}/police
```

---

## Ambulance request

```http
POST /api/incidents/{incident_id}/ambulance
```

---

## Hospital notification

```http
POST /api/incidents/{incident_id}/hospital
```

---

## Traffic response

```http
POST /api/incidents/{incident_id}/traffic
```

---

## General response update

```http
PATCH /api/incidents/{incident_id}/response
```

Example:

```json
{
  "police_status": "DISPATCHED",
  "ambulance_status": "EN_ROUTE",
  "hospital_status": "NOTIFIED",
  "traffic_status": "DIVERSION_INITIATED"
}
```

---

## Officer voice update

```http
POST /api/incidents/{incident_id}/voice-update
```

Input:

```json
{
  "transcript": "Two officers dispatched. Ambulance is en route."
}
```

The backend extracts and applies the response updates.

---

## Resolve incident

```http
POST /api/incidents/{incident_id}/resolve
```

Changes the incident status to:

```text
RESOLVED
```

---

# 🏥 Emergency Facility Data

For the hackathon prototype, emergency facilities are stored as mock/static data.

Example:

```json
[
  {
    "id": "H001",
    "name": "City Hospital",
    "type": "hospital",
    "latitude": 10.015,
    "longitude": 76.341
  },
  {
    "id": "A001",
    "name": "Ambulance Unit 1",
    "type": "ambulance",
    "latitude": 10.020,
    "longitude": 76.345
  }
]
```

The location service calculates nearby facilities based on the incident location.

Real ambulance APIs and hospital APIs are **not part of the hackathon implementation**.

---

# 🔐 Environment Variables

Create `.env`:

```env
DATABASE_URL=postgresql+psycopg://USER:PASSWORD@HOST:5432/postgres?sslmode=require

OPENAI_API_KEY=
OPENAI_MODEL=

FRONTEND_URL=http://localhost:3000
```

Never commit `.env`.

Use `.env.example` instead.

## Run with Docker

From a fresh clone, the demo starts without an `.env` file or private credentials:

```bash
docker compose up --build
```

Open `http://localhost:3000` to use the actual AcciVoice application. Docker Compose defaults to the existing browser mock/demo mode, which supports the reporting flow and demo accounts without the backend, Supabase, OpenAI, or Google Maps keys. The map uses the existing OpenStreetMap fallback when no Google key is configured. `.env.example` documents optional configuration; `.env` is not required for demo startup.

Live backend integration remains available through the optional `live` Compose profile. Configure a root `.env` with the external Supabase PostgreSQL `DATABASE_URL`, backend `SUPABASE_URL`, and frontend public Supabase settings, then migrate and start:

```bash
docker compose --profile live run --rm --entrypoint alembic backend upgrade head
docker compose --profile live up --build
```

The frontend uses `NEXT_PUBLIC_API_URL=http://localhost:8000` for browser access to the API. Public `NEXT_PUBLIC_*` values are embedded in the frontend build; database credentials and backend-only keys must remain private. No database container is included.

## Google Maps (frontend)

The control room and hospital incident maps use Google Maps when `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` is configured; otherwise they use OpenStreetMap. To use Google Maps, create a browser API key in Google Cloud, enable **Maps JavaScript API**, restrict the key to the frontend's local and deployed website origins, and add it to `frontend/.env.local`. This key is delivered to browsers, so apply website restrictions and Google Cloud quotas; do not use an unrestricted server credential. Facility assignment and distance calculations still use backend facility data and straight-line distances.

---

# 🚀 Local Development

## Install

```bash
cd backend

python -m venv venv
```

Activate:

### Linux / macOS

```bash
source venv/bin/activate
```

### Windows

```bash
venv\Scripts\activate
```

Install dependencies:

```bash
pip install -r requirements.txt
```

---

## Start server

```bash
uvicorn app.main:app --reload
```

Backend:

```text
http://localhost:8000
```

Swagger API documentation:

```text
http://localhost:8000/docs
```

---

# 🎬 Live Demo

See **[DEMO.md](DEMO.md)** for the 3-minute presentation script, the demo sign-ins for each
role (police, hospital, state admin, district admin) and what to do if something goes wrong.

---

# 🧪 Example Demo Flow

Use this example to test the complete backend:

### Step 1

Send transcript:

```text
"Kakkanad junctioninte aduthu oru accident undayi. Bike-um car-um aanu. Bike rider injured aanu. Road block aanu."
```

### Step 2

AI returns:

```text
Location:
Kakkanad Junction

Vehicles:
Bike, Car

Injury:
Yes

Road blocked:
Yes

Priority:
HIGH
```

### Step 3

Create:

```text
ACC-1024
```

### Step 4

Dispatch police.

```text
Police:
DISPATCHED
```

### Step 5

Request ambulance.

```text
Ambulance:
DISPATCHED
```

### Step 6

Notify nearby hospital.

```text
Hospital:
NOTIFIED
```

### Step 7

Start traffic diversion.

```text
Traffic:
DIVERSION_INITIATED
```

### Step 8

Officer gives voice update.

```text
"Two officers dispatched. Ambulance is en route. City Hospital has been notified."
```

### Step 9

Backend updates the incident timeline.

### Step 10

Resolve the incident.

```text
Status:
RESOLVED
```

---

# 🛠️ Development Strategy

The backend should be implemented in small, independently testable features.

Recommended order:

```text
1. FastAPI setup
2. Database setup
3. Incident model
4. Pydantic schemas
5. Create incident API
6. List/detail APIs
7. AI extraction
8. /analyze API
9. Emergency facility data
10. Location service
11. Ambulance service
12. Hospital service
13. Police response
14. Traffic response
15. Incident timeline
16. Officer voice updates
17. Error handling
18. Tests
19. Frontend integration
20. Demo preparation
```

Each feature should be committed separately using clear Git commit messages.

Example:

```text
feat(backend): initialize FastAPI application
feat(db): add incident model
feat(api): add incident creation endpoint
feat(ai): add accident extraction
feat(response): add ambulance dispatch
feat(response): add hospital notification
feat(timeline): add incident events
feat(api): add officer voice updates
```

**Do not push automatically.** All commits should remain local until reviewed.

---

# 🚫 Out of Scope

This prototype does not attempt to implement:

- Real police authentication
- Real ambulance dispatch
- Real hospital APIs
- Medical diagnosis
- Complex traffic prediction
- Hospital patient management
- Payment systems
- Large-scale production infrastructure
- Full emergency-service integration

The objective is to demonstrate the **complete voice-to-response workflow** convincingly.

---

# 🎬 Final Demo Story

The ideal demo should follow one continuous incident:

```text
Witness sees accident
        ↓
Witness speaks Malayalam/Manglish
        ↓
Wispr transcribes
        ↓
AI understands accident
        ↓
Witness confirms
        ↓
ACC-1024 created
        ↓
Nearby hospital identified
        ↓
Ambulance requested
        ↓
Police dispatched
        ↓
Hospital notified
        ↓
Traffic diversion initiated
        ↓
Officer gives voice update
        ↓
Dashboard updates
        ↓
Timeline records everything
        ↓
Incident resolved
```

## Core Product Idea

**AcciVoice turns a witness's natural voice into coordinated emergency action.**
