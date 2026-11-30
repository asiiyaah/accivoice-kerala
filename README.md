# AcciVoice Kerala

**See an accident. Speak naturally. Get the right help moving.**

AcciVoice Kerala is a **voice-first emergency incident reporting and response-coordination platform** built as a hackathon prototype. A witness can describe a road accident in natural spoken language (**Malayalam, Manglish, or English**) instead of filling out a long structured form. AcciVoice converts the transcript into structured incident details, asks the witness to review and confirm or correct what was understood, registers the incident, assigns the nearest active hospital, and coordinates simulated police, hospital, ambulance, and traffic workflows.

## 🔗 Live demo: [accivoice-kerala-mu.vercel.app](https://accivoice-kerala-mu.vercel.app/)

Runs in demo mode — no sign-up or keys needed, and every visitor gets their own private copy of the demo data. Open it on a phone in Chrome for the microphone (or dictate with Wispr Flow). All demo passwords are `demo1234`:

| Role | Sign in | Email |
|---|---|---|
| Witness | — (tap **Report accident**) | no account needed |
| Police control room | [/control/login](https://accivoice-kerala-mu.vercel.app/control/login) | `police@demo.in` |
| Hospital desk | [/hospital/login](https://accivoice-kerala-mu.vercel.app/hospital/login) | `general.hospital@demo.in` (Kochi) · `hospital@demo.in` (City Hospital) |
| State admin | [/login](https://accivoice-kerala-mu.vercel.app/login) | `admin@demo.in` |

A report goes to the nearest hospital — e.g. a Vyttila report reaches General Hospital. More example reports and every hospital login: [DEMO.md](DEMO.md) and *Demo Accounts & Roles* below.

> **Prototype Notice:** This repository is a hackathon prototype. Police, hospital, ambulance, and traffic actions update application state and simulated datasets only — no real emergency dispatch service, hospital network, or government system is contacted.

---

## Table of Contents

- [The Problem](#the-problem)
- [Our Solution](#our-solution)
- [Key Features](#key-features)
- [Voice-First Architecture & Wispr Flow](#voice-first-architecture--wispr-flow)
- [End-to-End Workflow](#end-to-end-workflow)
- [System Architecture](#system-architecture)
- [Technology Stack](#technology-stack)
- [Authentication & Roles](#authentication--roles)
- [Incident Data Model](#incident-data-model)
- [Incident Lifecycle & Response Workflows](#incident-lifecycle--response-workflows)
- [Maps & Geolocation](#maps--geolocation)
- [Demo / Mock Mode & Demo Data](#demo--mock-mode--demo-data)
- [Local Setup (Docker)](#local-setup-docker)
- [Local Testing Guide](#local-testing-guide)
- [Demo Accounts & Roles](#demo-accounts--roles)
- [Live Configuration & Local Development](#live-configuration--local-development)
- [API Overview](#api-overview)
- [Project Structure](#project-structure)
- [Security & Privacy](#security--privacy)
- [Testing](#testing)
- [WISPR × Scaler Hackathon](#wispr--scaler-hackathon)
- [Team Contributions](#team-contributions)
- [Future Scope](#future-scope)
- [License](#license)

---

## The Problem

When someone witnesses a road accident, every second matters—yet traditional digital reporting tools expect calm, precise form-filling. An accident witness often:

- is under stress or shock
- has limited time to spare at the scene
- struggles to type accurately on a mobile keyboard
- does not know which specific details responders need first
- has difficulty navigating multi-field forms or English-only interfaces
- needs to communicate location, vehicles, injuries, and traffic impact quickly

AcciVoice shifts the initial reporting burden from structured manual forms to natural voice interaction.

---

## Our Solution

```text
See an accident
      ↓
Speak naturally (Malayalam, Manglish, or English)
      ↓
Transcript captured in AcciVoice input
      ↓
Extract structured accident information
      ↓
Witness reviews, corrects, and confirms (contact details by one spoken sentence)
      ↓
Incident reaches the police first (with GPS position & witness call-back)
  · injury reported → nearest hospital is pre-alerted at once
      ↓
Police verify (or reject a false/duplicate report), then coordinate
Police, Hospital, Ambulance & Traffic responses
      ↓
Ambulance takes the patient to hospital and hands over
      ↓
Police close the incident; witness tracks every step
```

AcciVoice converts an unstructured spoken witness description into a verified incident record that powers separate, role-scoped workflows for citizens, the police control room, hospital desks, and administrators.

---

## Key Features

### Citizen / Witness
- **Voice-first reporting flow:** Guided 4-step mobile-first flow (`/report` → `/report/listening` → `/report/review` → `/report/details` → `/report/submitted`).
- **Multilingual support:** Witness UI toggles between English and Malayalam (`മലയാളം`), and transcript analysis handles English, Malayalam script, and Manglish (transliterated Malayalam).
- **Transcript review & correction:** Displays extracted location, vehicles, injury flag, road blockage, and priority while explicitly flagging missing or uncertain fields instead of guessing. Witnesses can refine details by voice or text before submission.
- **Guest-first reporting:** Witnesses do not need an account to report. Contact details (`name`, `phone`, `email`) are captured after confirmation.
- **Contact details by voice:** A single **Say all your details** mic splits one sentence (e.g. *"My name is Athira, number 98470 01234, email athira at gmail dot com"*) into name, mobile and email. Understands English, Manglish, Malayalam and Hindi name phrases, fills only what was clearly said, and never guesses. A whole sentence dictated with Wispr Flow into any field is split the same way.
- **Exact location, automatically:** The witness's position is requested (one browser prompt, never blocking) as soon as they start speaking, with its GPS accuracy. A position older than 5 minutes is never reused for a new report; without GPS the pin falls back to the centre of the place they named.
- **Wispr Flow guidance:** The speaking screen shows a card explaining how to dictate with Wispr Flow (hold Fn on Mac, Ctrl + Win or Caps Lock on Windows). Browsers without speech recognition show a greyed mic with an explanation instead of hiding it.
- **Installable app (PWA):** "Add to Home Screen" on phones, with shortcuts for Report, Police and Hospital.
- **Responder sign-in from the home page:** A footer links Police, Hospital and Admin to their own sign-in; reporting stays the home page's only main action.
- **Live incident tracking:**
  - **Guest tracking** (`/track/{incident_id}#token=...`) via an emailed, incident-scoped bearer link.
  - **Account-linked tracking** (`/incidents/{incident_id}` and `/reporter`) for signed-in reporters or guests who later claim their report via a one-time claim link (`/create-account#claim_token=...`).
  - **Device snapshot fallback:** Displays the locally saved report status on the reporting device when not signed in.

### Police / Control Room
- **Operations overview** (`/control`): Live metrics (active incidents, high/critical count, awaiting police, simulated ambulances free, resolved today), new-incident alert banner, live map, and chronological incident feed.
- **Filterable incident board** (`/control/incidents`): Filter by status (`Active`, `Resolved`, `All`), priority (`CRITICAL`, `HIGH`, `MEDIUM`, `LOW`), Kerala district, or search by location/ID.
- **Incident command view** (`/control/incidents/{id}`): Displays priority, extracted facts, witness transcript, coordinates, nearby simulated police station distance/ETA, response coordination tabs, and full timeline.
- **Police-first verification:** Every report arrives **Unverified**. Police **Verify** it or **Reject** it (false report, duplicate or other, with a note); rejecting closes it and withdraws any hospital pre-alert. Dispatching officers also verifies a report. The sidebar counts reports awaiting verification.
- **Witness call-back:** Police (only) see the witness's name and phone with a **Call** button, so they can confirm the report before verifying. Hospitals and admins never receive it.
- **Location card with directions:** Shows whether the pin is **GPS from the witness's phone (± metres)** or **approximate (centre of the named place)**, plus a **Directions** button (Google Maps).
- **Request nearest hospital:** For a report without injury that turns out to need medical help.
- **Dispatch & arrival workflow:** Transition police response through `PENDING` → `DISPATCHED` → `ARRIVED`.
- **Closing checklist:** "Before closing" lists what is still open (police on scene, patient handed over, traffic normal); when everything is done a **Ready to close** banner offers **Resolve incident**. Police attendance is only required for injury accidents, blocked roads, or once officers were dispatched — a minor accident (no injury, road clear) can be closed after verification and is recorded as *closed without police attendance*.
- **Voice commands & updates (Wispr Flow or mic):** Officers dictate commands and notes in one sentence — e.g. *"Verify report, dispatch police and start diversion"* or *"Police reached the scene, traffic normal, close the incident"*. Supported: verify report, dispatch police / police reached, start diversion / traffic normal, request hospital, close incident. A preview shows exactly what will happen (and what is skipped and why) before **Confirm**; every update is logged to the timeline. Rejecting a report stays a button.

### Hospital & Ambulance
- **Hospital-isolated desk** (`/hospital`): Displays only incidents assigned to the signed-in hospital, grouped into *Awaiting your decision*, *Accepted — ambulance & arrival*, and *Closed & declined*.
- **Injury pre-alert:** When the witness reports an injury (and the position is known), the nearest active hospital (straight-line Haversine distance) is notified immediately, marked **Unverified — police checking**, so it can get ready while police verify. Reports without injury contact no hospital unless police request one. If police reject the report, the hospital sees **Withdrawn by police**.
- **Voice commands for the desk (Wispr Flow or mic):** *"Accept patient, dispatch nearest ambulance"*, *"Patient on board"*, *"Patient received"*. Steps run only in a valid order (dispatching includes requesting an ambulance, shown in the preview); out-of-order commands are skipped with a reason; nothing changes until **Confirm**. Declining stays a button.
- **Accept / decline with automatic reassignment:** Accepting enables ambulance coordination; declining records the decision and automatically reassigns the incident to the next nearest active eligible hospital (returning `hospital_status` to `PENDING` if none remain).
- **Ambulance workflow to the handover:** The hospital makes two decisions — **request** an ambulance, then **dispatch** a nearby simulated unit (with distance and ETA). The journey then runs strictly through `EN_ROUTE` → `ARRIVED` (at the scene) → `TRANSPORTING` (patient on board) → `AT_HOSPITAL` (handed over). In demo mode the crew's updates arrive automatically; in live mode the hospital marks each step and steps cannot be skipped. The desk shows *get the emergency team ready* while the patient travels and *Patient received* at the end.

### Traffic
- **Road blockage visibility:** Witness reports flagging `road_blocked` surface directly in the incident feed, command view, and traffic tab.
- **Traffic coordination:** Police control room operators can confirm road blockage, initiate traffic diversion (`DIVERSION_INITIATED`), and clear traffic back to `NORMAL`.

### Admin
- **Two-tier administration** (`/admin`):
  - **State Admin (`ADMIN`):** Full visibility across all 14 Kerala districts, per-district overview table, hospital management, hospital staff provisioning, police officer account management (`/admin/police`), district admin management (`/admin/district-admins`), staff Supabase identity linking, and statewide audit log.
  - **District Admin (`DISTRICT_ADMIN`):** Scoped strictly to one assigned district (e.g., Ernakulam `EKM`) for hospital management, hospital user provisioning, read-only incident viewing, and district audit logs. Out-of-scope records return HTTP 404 server-side.
- **Append-only audit log** (`/admin/audit`): Records actor, role, action, target, district, and field-level before/after diffs in the same database transaction (passwords are logged only as `"changed"`).

---

## Voice-First Architecture & Wispr Flow

AcciVoice separates **external speech-to-text dictation** from **server-side/client-side transcript analysis**:

```text
User speaks
    ↓
Wispr Flow (primary external voice-to-text input)
    ↓
Wispr Flow types transcript into the focused AcciVoice input field
    ↓
AcciVoice receives transcript text (POST /api/analyze)
    ↓
Transcript normalization, language detection & deterministic field extraction
    ↓
Structured accident information (with missing/uncertain field flags)
    ↓
Witness review, voice/text correction & confirmation
```

> **Wispr Flow Integration Note:** AcciVoice is designed for **Wispr Flow** as its primary voice-input method. Wispr Flow acts as the user's external voice-to-text layer and types the spoken transcript directly into the focused AcciVoice text box. AcciVoice then processes the resulting text to extract structured accident information. **The repository does not use a custom Wispr API, Wispr SDK, or server-side audio transcription (such as Whisper/OpenAI).**

### Speech-to-Text Input & Fallbacks
1. **Wispr Flow (Primary):** The `/report/listening` screen automatically focuses the transcript `<textarea>` (and `/report/review` focuses the correction box when editing) so Wispr Flow dictation lands directly in the field.
2. **Browser Web Speech API (Fallback):** `frontend/components/VoiceButton.tsx` provides a microphone button backed by `SpeechRecognition` / `webkitSpeechRecognition` (supporting `ml-IN` and `en-IN`) for devices without Wispr Flow. A floating card on `/report/listening` tells witnesses how to use Wispr Flow before they speak; in browsers without speech recognition (e.g. Firefox) the mic is shown greyed out with an explanation.
3. **Manual Text Input (Fallback):** Witnesses or evaluators can type or paste transcripts directly into the input field if microphone access is unavailable.

### Transcript Analysis (`POST /api/analyze`)
- Accepts **transcript text only** (never audio) and does not create or persist an incident.
- Uses a **deterministic rule-based extractor** (`backend/app/services/ai_extraction.py`) in live mode (and a matching keyword extractor in `frontend/lib/mock.ts` when `NEXT_PUBLIC_MOCK_ANALYZE=true`):
  - **Normalization (`text_normalizer.py`):** Strips hesitation fillers (`uh`, `erm`, `hmm`, `um`), collapses non-negation repeated words, and normalizes common ASR typos while preserving the original `transcript` verbatim.
  - **Location extraction:** Recognizes Kerala locations in English, Manglish (e.g., `Kakkanad junctioninte aduthu` → `Kakkanad Junction`), and Malayalam script. Generic phrases like `"near the junction"` are marked missing/uncertain rather than guessed.
  - **Vehicle extraction:** Normalizes aliases into `bike`, `scooter`, `car`, `bus`, `lorry`, `auto`, `bicycle`, and `pedestrian`.
  - **Injury & blockage detection:** Evaluates positive and negative cues across English, Manglish, and Malayalam, while flagging hedged/question phrases (e.g., *"might be injured"*, *"പരിക്കുണ്ടോ?"*) in `uncertain_fields` and omitted facts in `missing_fields`.
  - **Priority classification (`priority_service.py`):**
    - `CRITICAL`: Explicit immediate-danger cues (e.g., unconscious, not breathing, severe/heavy bleeding, trapped, `bodhamilla`, `kudungi`, unless negated).
    - `HIGH`: Injury reported or road blocked.
    - `MEDIUM`: Default when no injury, blockage, or critical cue is reported.
    - *(Priority reflects reported urgency, not a medical diagnosis.)*
  - **Corrections (`correction_service.py`):** Supports appended `Correction from witness:` blocks as well as structured `extracted` + `corrections` updates that recalculate priority without re-running raw extraction.

---

## End-to-End Workflow

1. **Citizen initiates report:** Opens `/` and taps **Report accident** (optionally toggling Malayalam UI and sharing device GPS).
2. **Voice report:** Speaks naturally on `/report/listening` using Wispr Flow (or browser mic/text fallback).
3. **Transcript analysis:** `POST /api/analyze` extracts structured fields, language label, priority, and any missing/uncertain flags.
4. **Review & confirmation:** On `/report/review`, the witness verifies the structured summary or applies voice/text corrections.
5. **Reporter details & incident creation:** On `/report/details`, the witness enters contact info (`name`, `phone`, `email`) and submits `POST /api/incidents`, generating an ID (`ACC-1001`, etc.) and deriving the administrative Kerala district from coordinates.
6. **Police first:** The report reaches `/control` as **Unverified** (`verification_status = PENDING`), with the witness's name/phone (police only) and the location source (GPS ± metres, or approximate).
7. **Injury pre-alert:** If an injury was reported and the position is known, the backend immediately notifies the nearest active hospital (`HOSPITAL_ASSIGNED`, `HOSPITAL_NOTIFIED`) and sends the assignment email (mocked by default, or SMTP). Without injury, no hospital is contacted.
8. **Verification:** Police call the witness back if needed, then **Verify** (or **Reject** a false/duplicate report, which withdraws any hospital pre-alert). Dispatching officers or requesting a hospital also verifies the report.
9. **Police & traffic response:** Police dispatch units (`DISPATCHED` → `ARRIVED`), manage traffic diversions (`DIVERSION_INITIATED` → `NORMAL`), or issue officer voice updates.
10. **Hospital & ambulance response:** The assigned hospital accepts (or declines for automatic reassignment), requests and dispatches an ambulance, which runs `EN_ROUTE` → `ARRIVED` → `TRANSPORTING` → `AT_HOSPITAL` (patient handed over).
11. **Citizen tracking:** The witness sees *Police are checking your report*, then live statuses — *On the way to {hospital}*, *The injured person is at {hospital}* — via `/track/{id}#token=...` (guest) or `/incidents/{id}` (signed-in/claimed), in English or Malayalam.
12. **Closing:** When every responder is done the control room sees **Ready to close** and marks the incident `RESOLVED`; the witness sees *Incident closed — thank you for reporting*. Minor accidents can be closed after verification without sending officers.

---

## System Architecture

```mermaid
flowchart TD
    Citizen["Citizen / Witness"] -->|"Speaks naturally (Wispr Flow / Mic / Text)"| Frontend["Next.js Frontend (App Router)"]
    Frontend -->|"POST /api/analyze (Transcript Text)"| Analyze["Transcript Analysis Service"]
    Analyze -->|"Structured Fields + Flags"| Frontend
    Citizen -->|"Confirms + Contact Details"| Frontend
    Frontend -->|"POST /api/incidents"| API["FastAPI Backend"]
    API -->|"Persist Incidents, Claims, Audit, Facilities"| DB[("PostgreSQL (Supabase)")]
    API -->|"Token Verification / Provisioning"| SupaAuth["Supabase Auth"]
    API -->|"Nearest Active Hospital Lookup"| HospAssign["Hospital Assignment & Email"]
    API -->|"Operational Status & Timeline"| Police["Police Control Room (/control)"]
    API -->|"Assigned Incident & Ambulance Flow"| Hospital["Hospital Desk (/hospital)"]
    API -->|"Hospital / Staff / District Admin / Audit"| Admin["Admin Console (/admin)"]
    Police -->|"Dispatch, Traffic Diversion, Voice Update, Resolve"| API
    Hospital -->|"Accept / Decline & Ambulance Progression"| API
    Citizen -->|"Guest Token or Reporter JWT Tracking"| API
```

### Architecture Summary
- **Client-Side Demo Mode vs. Live Mode:** When `NEXT_PUBLIC_USE_MOCK=true` (the default for Docker Compose evaluation), the Next.js frontend runs entirely in the browser using `frontend/lib/mock.ts` and `localStorage`, mirroring backend state transitions and role boundaries without requiring FastAPI, PostgreSQL, or Supabase.
- **Live Mode:** When `NEXT_PUBLIC_USE_MOCK=false`, Next.js communicates with the FastAPI backend (`backend/app/main.py`), which validates Supabase Auth JWTs against JWKS (or legacy HS256 secret), enforces role and district authorization via SQLAlchemy against PostgreSQL, and manages schema migrations via Alembic.

---

## Technology Stack

### Frontend
- **Framework:** Next.js 15 (`App Router`), React 19, TypeScript
- **Styling:** Tailwind CSS v4 (`@tailwindcss/postcss`)
- **Maps:** Leaflet (`leaflet`) + React Leaflet (`react-leaflet`) for OpenStreetMap fallback; Google Maps JavaScript API (`IncidentMap.tsx`) when `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` is configured
- **Auth Client:** `@supabase/supabase-js`

### Backend
- **Framework:** Python, FastAPI, Uvicorn
- **Validation & Settings:** Pydantic v2, `pydantic-settings`
- **ORM & Database:** SQLAlchemy 2, Alembic, `psycopg[binary]` (PostgreSQL 100% — SQLite is explicitly rejected at runtime)
- **Auth Verification:** `PyJWT[crypto]` (verifies Supabase JWKS / JWTs)
- **Testing:** `pytest`, `httpx2`

### Authentication & Infrastructure
- **Identity Provider (Live Mode):** Supabase Auth
- **Database (Live Mode):** External PostgreSQL / Supabase PostgreSQL
- **Containers:** Docker, Docker Compose

### Voice
- **Primary Input:** Wispr Flow (external desktop/mobile voice-to-text typing into focused inputs)
- **Fallback Input:** Browser Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`) and manual text entry

---

## Authentication & Roles

The backend enforces five database-controlled roles (`users.role`), mapped to four frontend console areas:

| Backend Role | Access Scope | Frontend Area |
|---|---|---|
| `REPORTER` | Submit incidents; view and track only incidents linked to or claimed by their account | `/`, `/report/*`, `/incidents/[id]`, `/reporter` |
| `POLICE` | View all incidents across Kerala; manage police dispatch/arrival, traffic status, officer voice updates, and incident resolution; cannot modify hospital/ambulance status (HTTP 403) | `/control`, `/control/incidents`, `/control/incidents/[id]` |
| `HOSPITAL` | Belongs to exactly one `hospital_id`; view and act (`accept`, `decline`, `ambulance/*`) **only** on incidents assigned to their own hospital | `/hospital`, `/hospital/incidents/[id]` |
| `DISTRICT_ADMIN` | Manage hospitals, hospital staff, view incidents (read-only), and read audit logs strictly within their assigned `district` code; out-of-scope requests return HTTP 404 | `/admin`, `/admin/hospitals/*`, `/admin/audit` |
| `ADMIN` | State-level admin across all 14 districts; all `DISTRICT_ADMIN` capabilities statewide plus creating/managing `DISTRICT_ADMIN` and `POLICE` accounts and linking staff Supabase identities | `/admin/*` (including `/admin/police`, `/admin/district-admins`) |

### Guest-First Reporting & Claiming Flow

```text
Citizen reports incident without signing in (POST /api/incidents)
        ↓
Incident saved; Reporter contact record created/reused (separate from User login)
        ↓
Confirmation email generated with two distinct URL-fragment links:
  1. Guest Live Tracking: /track/{incident_id}#token=... (30-day expiry)
  2. Optional Account Claim: /create-account#claim_token=... (single-use, 24h default)
        ↓
Guest tracks progress without an account (X-Guest-Tracking-Token header)
  — or —
Guest signs up via Supabase Auth and claims the report (POST /api/auth/claim)
```

---

## Incident Data Model

Core fields defined in `backend/app/models/incident.py` and `backend/app/schemas/incident.py`:

| Field | Type / Values | Notes |
|---|---|---|
| `id` | `string` (e.g., `ACC-1001`) | Reserved atomically from PostgreSQL `incident_id_seq` |
| `transcript` | `text` | Original witness speech transcript (and appended corrections) |
| `location` | `string` | Human-readable accident location label |
| `latitude`, `longitude` | `float \| null` | Optional coordinates from device GPS or known place lookup |
| `location_source` | `GPS \| PLACE \| null` | Where the pin came from: the witness's phone, or the centre of the named place |
| `location_accuracy_m` | `int \| null` | GPS accuracy radius in metres (GPS only) |
| `vehicles` | `list[str]` (JSON) | Involved vehicles (e.g., `["bike", "car"]`) |
| `injury_reported` | `boolean` | Whether injury was reported |
| `road_blocked` | `boolean` | Whether road blockage was reported |
| `priority` | `LOW \| MEDIUM \| HIGH \| CRITICAL` | Reported urgency level |
| `status` | `REPORTED \| CONFIRMED \| RESPONDING \| RESOLVED` | Overall incident lifecycle status |
| `verification_status` | `PENDING \| VERIFIED \| REJECTED` | Police-first check of every report (reports before migration 0004 are `VERIFIED`) |
| `police_status` | `PENDING \| DISPATCHED \| ARRIVED` | Police response state |
| `hospital_status` | `PENDING \| NOT_REQUIRED \| NOTIFIED \| ACCEPTED \| DECLINED \| WITHDRAWN` | Hospital coordination state (`WITHDRAWN` when police reject the report) |
| `ambulance_status` | `NOT_REQUIRED \| REQUESTED \| DISPATCHED \| EN_ROUTE \| ARRIVED \| TRANSPORTING \| AT_HOSPITAL` | Ambulance workflow state (`ARRIVED` = at the scene; `AT_HOSPITAL` = patient handed over) |
| `traffic_status` | `NORMAL \| BLOCKED \| DIVERSION_INITIATED` | Traffic response state (frontend shows `NOT_REQUIRED` when untouched & no blockage) |
| `hospital_id` | `int \| null` | Foreign key to assigned `hospitals.id` |
| `district` | `string \| null` | Kerala district code (e.g., `EKM`, `KKD`) derived from coordinates for admin/filtering only |
| `reporter_id` | `int \| null` | Foreign key to `reporters.id` |
| `created_at`, `updated_at` | `datetime` (UTC) | Timezone-aware timestamps |
| `timeline` | `list[IncidentEvent]` | Ordered operational history (`timestamp`, `event`, `message`, `actor_role`, `actor_id`) |

---

## Incident Lifecycle & Response Workflows

### Overall Incident Lifecycle
```text
REPORTED
    ↓
CONFIRMED
    ↓
RESPONDING   (triggered automatically when police move off PENDING)
    ↓
RESOLVED     (set by Police via POST /api/incidents/{id}/resolve)
```

### Police Verification *(every report)*
```text
PENDING  ──→  VERIFIED   (Verify, or any police response action / hospital request)
   └──────→  REJECTED   (false report / duplicate / other — closes the report, withdraws any hospital pre-alert)
```

### Police Response
```text
PENDING  ──→  DISPATCHED  ──→  ARRIVED
```
*(Officers are only required on scene before closing for injury accidents, blocked roads, or once dispatched; a minor accident can be resolved after verification and is recorded as "closed without police attendance".)*

### Hospital Coordination
```text
NOT_REQUIRED   (no injury reported — police can request a hospital)
    ↓  (injury reported → nearest active hospital pre-alerted on creation, while police verify)
NOTIFIED
    ├──→ ACCEPTED   (enables hospital ambulance workflow)
    ├──→ DECLINED   (auto-reassigns to next nearest active hospital, or returns to PENDING)
    └──→ WITHDRAWN  (police rejected the report)
```

### Ambulance Response *(managed by the assigned hospital after acceptance)*
```text
NOT_REQUIRED
    ↓
REQUESTED  ──→  DISPATCHED  ──→  EN_ROUTE  ──→  ARRIVED  ──→  TRANSPORTING  ──→  AT_HOSPITAL
                                               (at scene)    (patient on board)  (handed over)
```

### Traffic Response *(managed by Police)*
```text
NORMAL / BLOCKED  ──→  DIVERSION_INITIATED  ──→  NORMAL
```
*(In the frontend UI, incidents with `road_blocked = false` and no traffic updates display `NOT_REQUIRED` until marked `BLOCKED`.)*

---

## Maps & Geolocation

- **Provider Selection (`frontend/components/control/Map.tsx`):**
  - Uses **Google Maps** (`IncidentMap.tsx`) when `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` is configured at build/runtime.
  - Automatically falls back to **OpenStreetMap** (`OpenStreetMapMap.tsx` via Leaflet / React Leaflet) when no Google Maps key is set, ensuring the map works out of the box with zero API keys.
- **Map Markers:**
  - **Incidents:** Color-coded by priority (`CRITICAL` purple, `HIGH` red, `MEDIUM` amber, `LOW` gray, `RESOLVED` muted gray) with a pulsing animation on active incidents.
  - **Emergency Facilities:** Displays nearby hospitals (`H`), ambulance bases (`A`), and police stations (`P`) from `/api/facilities/nearby` (`backend/data/emergency_facilities.json`) in live mode or `frontend/lib/geo.ts` in mock mode.
- **Location source & accuracy:** Each incident records whether its pin is **GPS** from the witness's phone (with accuracy in metres) or **PLACE** (centre of the named location). Police and hospitals see this on a location card with a **Directions** link to Google Maps. GPS is where the witness's phone was when reporting, so their spoken landmarks are shown alongside.
- **Distance Calculations:** Hospital assignment and nearby facility sorting use straight-line Haversine distance, not live road-routing ETA.

---

## Demo / Mock Mode & Demo Data

The default Docker and frontend configuration runs in **mock mode** (`NEXT_PUBLIC_USE_MOCK=true`), persisting state in browser `localStorage` so multiple tabs (Citizen, Police Control Room, Hospital Desk, Admin) share the same simulated dataset offline.

- **Pre-seeded Demo Incidents (`frontend/lib/mock.ts`):** **13 realistic Kerala incidents** (`ACC-1011` through `ACC-1023`) across Kakkanad Junction, Edappally Toll Junction, Infopark, Vyttila, Palarivattom, Kalamassery, Aluva, MG Road (Kochi), Ernakulam South, Kollam Chinnakada, Thrissur Swaraj Round, Kozhikode Mavoor Road, and Thiruvananthapuram Kazhakootam.
- **Coverage:** Includes `MEDIUM`, `HIGH`, and `CRITICAL` priorities; `REPORTED`, `CONFIRMED`, `RESPONDING`, and `RESOLVED` statuses; pending police, dispatched/arrived police, hospital notified/accepted/declined states, ambulance requested/dispatched/en-route/arrived stages, and traffic blockage/diversion states.
- **Demo Facilities:** `frontend/lib/geo.ts` seeds 11 hospitals, 8 ambulance units, and 8 police stations across Kerala (plus Kannur District Hospital seeded as inactive in `frontend/lib/admin.ts`).

> The demo dataset allows evaluators to explore different stages of the emergency-response workflow without manually creating every scenario. All incidents, alerts, and dispatches in demo mode are simulated.

To reset demo incidents at any time, click **Reset demo data** at the bottom of the control room sidebar (or run `localStorage.clear()` in DevTools to reset demo accounts and hospitals too).

---

## Local Setup (Docker)

From a fresh clone, the fastest way to evaluate AcciVoice Kerala requires **no `.env` file**, **no Supabase account**, and **no database credentials**:

```bash
cd accivoice-kerala
docker compose up --build
```

Then open:

```text
http://localhost:3000
```

### How the Default Docker Setup Works
- Starts only the `frontend` container on port `3000` with `NEXT_PUBLIC_USE_MOCK=true`.
- Runs the full Citizen, Police Control Room, Hospital Desk, and Admin workflows in browser mock/demo mode using OpenStreetMap.
- The `backend` service in `docker-compose.yml` is scoped to the `live` profile (`profiles: ["live"]`) and does not start by default.
- No PostgreSQL container is included in `docker-compose.yml`; live mode connects to an external PostgreSQL / Supabase PostgreSQL database.

---

## Local Testing Guide

Once `docker compose up --build` is running and `http://localhost:3000` is open (for the smoothest browser speech fallback if not using Wispr Flow, Chrome is recommended; open Citizen, Control Room, and Hospital Desk in separate tabs/windows):

### 1. Citizen / Reporter Flow (`/`)
1. Optionally toggle **മലയാളം** at the top right to verify the Malayalam citizen interface.
2. Click **Report accident** (`/report`) → **Start speaking** (`/report/listening`).
3. Ensure the transcript input box is focused.
4. Use **Wispr Flow** (hold your dictation key and speak naturally) — or use the browser microphone button / paste text directly.
   - Example natural Manglish speech:
     ```text
     Kakkanad junctioninte aduthu oru bikeum carum accident aayi.
     Oru aal injured aanu, road block aanu.
     ```
     *(This is an example of natural Malayalam/Manglish speech — you do not need to reproduce this exact sentence.)*
5. Verify the transcript appears in the box and click **Done speaking**.
6. On `/report/review`, inspect the extracted location, vehicles, injury status, road blockage, and priority (`HIGH`). Optionally tap **Correct** to test voice/text correction.
7. Click **Looks right**, enter reporter details (name, phone, email) on `/report/details`, and submit.
   - Contact details can be spoken in one go with **Say all your details** (e.g. *"My name is Athira, number 98470 01234, email athira at gmail dot com"*).
8. Note the assigned incident ID (e.g., `ACC-1024`) on `/report/submitted`, then open **View summary / Track** (`/incidents/{id}`): it shows *Police are checking your report* until police verify.
   - More tested example reports: see [DEMO.md](DEMO.md) (Vyttila, Aluva, Palarivattom, Kalamassery — English, Manglish and Malayalam).

### 2. Police Control Room (`/control/login` → `/control`)
1. Sign in at `http://localhost:3000/control/login` using the mock police demo account (`police@demo.in` / `demo1234`, or use the one-click fill button).
2. View the live map, incident feed, and the newly submitted incident.
3. Open the new incident (`/control/incidents/{id}`). It is **Unverified**: note the witness's name/phone with **Call**, and the location card (GPS ± metres or approximate, with **Directions**).
4. Click **Verify report** (or **Reject…** → *False report / Duplicate / Other* to see a closed report and a withdrawn hospital pre-alert).
5. Under **Response coordination → Police**, click **Dispatch police** (`PENDING` → `DISPATCHED`), then **Mark arrived at scene** (`DISPATCHED` → `ARRIVED`). For a no-injury report, the **Hospital** tab offers **Request nearest hospital**.
6. Test **Voice commands & updates**: click the box, dictate with Wispr Flow (or type) *"Verify report, dispatch police and start diversion"*, click **Check update** to see the preview, then **Confirm**. On the hospital desk, try *"Accept patient, dispatch nearest ambulance"* in its **Voice commands** panel.
7. Watch **Before closing** list what is left; when everything is done, **Ready to close** appears — click **Resolve incident**. A minor report (no injury, road clear) shows *Ready to close — minor, no attendance needed* right after verification.

### 3. Hospital Desk (`/hospital/login` → `/hospital`)
1. Sign in at `http://localhost:3000/hospital/login` with the account of the hospital the incident was assigned to (the nearest one — see the table under *Demo Accounts & Roles*; e.g. a Vyttila report usually goes to **General Hospital**, `general.hospital@demo.in`).
2. Open an incident under **Awaiting your decision** (`NOTIFIED`); an unverified injury report shows the *pre-alert — police are still verifying* banner.
3. Test **Accept incident** (`ACCEPTED`) or **Decline** (`DECLINED`).

### 4. Ambulance Workflow (inside `/hospital/incidents/{id}`)
After accepting an incident, step through the enforced ambulance sequence:
```text
REQUESTED  →  DISPATCHED  →  EN_ROUTE  →  ARRIVED  →  TRANSPORTING  →  AT_HOSPITAL
```
1. Click **1 · Request ambulance** (`REQUESTED`).
2. Select a nearby simulated ambulance unit and click **Dispatch** (`DISPATCHED`).
3. In demo mode, watch the crew's updates arrive by themselves (about 70 seconds in total): en route → at the scene → patient on board → handed over, ending in **Patient received**. Manual buttons (e.g. **Mark patient on board now**) skip the wait.

### 5. Traffic Workflow (inside `/control/incidents/{id}`)
1. Open an incident with `road_blocked = true` (e.g., `ACC-1023`, `ACC-1022`, or your newly reported incident).
2. Switch to the **Traffic** tab under **Response coordination**.
3. Click **Initiate diversion** (`BLOCKED` → `DIVERSION_INITIATED`), then **Mark traffic normal** (`NORMAL`).

### 6. Reporter Tracking Privacy Check
Switch back to the Citizen tracking tab (`/incidents/{id}`):
- Verify the reporter sees operational progress (`police_status`, `hospital_status`, `ambulance_status`, `traffic_status`), assigned hospital summary, and timeline events.
- In live mode, `/api/incidents/{id}/guest-tracking` and `/api/me/incidents/{id}` return operational status and timeline only—never private patient medical records, diagnoses, treatment details, hospital internal notes, or staff information.

---

## Demo Accounts & Roles

### Demo / Mock Mode (`NEXT_PUBLIC_USE_MOCK=true`)
Pre-seeded in `frontend/lib/auth.tsx` for local evaluation (mock mode only; password for all demo accounts is `demo1234`):

| Role | Email | Sign-in Path | Scope |
|---|---|---|---|
| **Police / Control Room** | `police@demo.in` | `/control/login` | All incidents, live map, police & traffic dispatch, officer voice updates, resolution |
| **Hospital Desk (City Hospital)** | `hospital@demo.in` | `/hospital/login` | Incidents assigned to City Hospital; accept/decline and ambulance workflow |
| **Hospital Desk (General Hospital, Kochi)** | `general.hospital@demo.in` | `/hospital/login` | Same, for General Hospital |
| **State Admin** | `admin@demo.in` | `/login` | All 14 districts, hospitals, hospital staff, police officers, district admins, audit log |
| **District Admin (Ernakulam)** | `ekm.admin@demo.in` | `/login` | Ernakulam (`EKM`) hospitals, staff, incidents (read-only), and district audit log |
| **Citizen / Witness** | *No account required* | `/` | Guest-first reporting and local/claimed tracking |

*(Each demo hospital has its own desk account, password `demo1234`: `mch.kochi@demo.in` (Medical College Hospital), `aluva.dh@demo.in` (District Hospital, Aluva), `thrissur.mch@demo.in`, `kozhikode.mch@demo.in`, `tvm.mch@demo.in`, `kollam.dh@demo.in`. A report goes to the nearest active hospital. From the home page, the **Police · Hospital · Admin** footer opens each sign-in.)*

### Live / Authenticated Mode (`NEXT_PUBLIC_USE_MOCK=false`)
- **No fixed credentials exist in source control.**
- Authentication is handled by **Supabase Auth** and verified by FastAPI.
- Bootstrap initial staff accounts from `backend/` after running migrations:
  - State admin: `python -m app.seed_admin` (requires `ADMIN_PASSWORD` ≥ 16 characters and `SUPABASE_SERVICE_ROLE_KEY`).
  - Demo police: `python -m app.seed_demo_police` (requires `DEMO_POLICE_PASSWORD` ≥ 12 characters and `SUPABASE_SERVICE_ROLE_KEY`).
  - Hospitals, hospital users, police users, and district admins can then be provisioned via the `/admin` console.

---

## Live Configuration & Local Development

### Root `.env` (for Docker `live` profile)
Copy `.env.example` to `.env` in `accivoice-kerala/` when running the live backend profile:

```env
# Backend private settings (never expose as NEXT_PUBLIC_*)
DATABASE_URL=your_postgresql_connection_string
SUPABASE_URL=your_supabase_project_url
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
SUPABASE_JWT_SECRET=               # Optional: legacy HS256 Supabase projects only
PUBLIC_APP_URL=http://localhost:3000
CORS_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
EMAIL_MODE=mock                    # "mock" or "smtp"

# Public browser settings (bundled into Next.js client build; non-secret)
NEXT_PUBLIC_API_URL=http://localhost:8000
NEXT_PUBLIC_USE_MOCK=false
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=   # Optional; OpenStreetMap used when unset
NEXT_PUBLIC_MOCK_ANALYZE=          # Optional; defaults to NEXT_PUBLIC_USE_MOCK
```

> **Important:** `NEXT_PUBLIC_*` variables are embedded in the browser bundle at build time and are public. Keep `DATABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`, and `SMTP_PASSWORD` strictly backend-only. Never commit `.env` or `frontend/.env.local`.

> **After pulling:** run `alembic upgrade head` once against the shared database whenever a new migration arrives (currently up to `0005_incident_location_source`). The API refuses to start until the database is at the newest revision.

### Running the Live Docker Profile
```bash
docker compose --profile live run --rm --entrypoint alembic backend upgrade head
docker compose --profile live up --build
```
- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:8000`
- OpenAPI / Swagger Docs: `http://localhost:8000/docs`

### Running Locally Without Docker
**Backend (`accivoice-kerala/backend`):**
```bash
cd backend
python -m venv .venv
# Linux/macOS: source .venv/bin/activate
# Windows PowerShell: .\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
cp .env.example .env   # Configure DATABASE_URL (and SUPABASE_URL as needed)
alembic upgrade head
uvicorn app.main:app --reload
```

**Frontend (`accivoice-kerala/frontend`):**
```bash
cd frontend
npm install
cp .env.example .env.local
npm run dev
```

---

## API Overview

### Health & Reference
| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| `GET` | `/` | Public | API status message |
| `GET` | `/health` | Public | Service health check |
| `GET` | `/api/districts` | Public | List Kerala's 14 districts (code, name, headquarters, coordinates) |
| `GET` | `/api/facilities/nearby` | Public | Find nearest static demo facilities (`hospital`, `police`, `ambulance`) |

### Analysis
| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| `POST` | `/api/analyze` | Public | Analyze accident transcript (or apply structured corrections) without creating an incident |

### Authentication & Account Claiming
| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| `POST` | `/api/auth/register` | Supabase Auth | Create `REPORTER` application profile for an authenticated Supabase identity |
| `POST` | `/api/auth/login` | — | Returns HTTP `410 Gone` (sign in through Supabase Auth) |
| `GET` | `/api/auth/me` | Authenticated | Return current user profile (including `hospital_name` for hospital users) |
| `POST` | `/api/auth/claim/details` | Public (valid token) | Retrieve email and name for a one-time claim token |
| `POST` | `/api/auth/claim` | Matching `REPORTER` | Link a guest-submitted incident to an authenticated reporter account |

### Incidents & Tracking
| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| `POST` | `/api/incidents` | Public / `REPORTER` | Create a confirmed incident (optional `location_source`, `location_accuracy_m`); pre-alerts the nearest hospital only when an injury is reported |
| `GET` | `/api/incidents` | `POLICE`, `ADMIN`, `DISTRICT_ADMIN` | List incidents (supports `?status=`, `?priority=`, `?district=`); police responses include the witness's name/phone (`witness`) |
| `GET` | `/api/incidents/{incident_id}` | `POLICE`, `ADMIN`, `DISTRICT_ADMIN`, or claiming `REPORTER` | Full responder details or safe reporter progress |
| `GET` | `/api/incidents/{incident_id}/guest-tracking` | Public (`X-Guest-Tracking-Token`) | Guest operational status and safe timeline whitelist |
| `GET` | `/api/me/incidents` | `REPORTER` | List incidents linked to/claimed by the signed-in reporter |
| `GET` | `/api/me/incidents/{incident_id}` | `REPORTER` | Read safe progress for one claimed incident |

### Police & Traffic Response
| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| `POST` | `/api/incidents/{incident_id}/police` | `POLICE` | Update `police_status` (`PENDING`, `DISPATCHED`, `ARRIVED`) |
| `POST` | `/api/incidents/{incident_id}/traffic` | `POLICE` | Update `traffic_status` (`NORMAL`, `BLOCKED`, `DIVERSION_INITIATED`) |
| `PATCH` | `/api/incidents/{incident_id}/response` | `POLICE` | Update police and/or traffic statuses together (rejects hospital/ambulance fields with HTTP 403) |
| `POST` | `/api/incidents/{incident_id}/voice-update` | `POLICE` | Apply officer voice update for police/traffic statuses and log transcript |
| `POST` | `/api/incidents/{incident_id}/verify` | `POLICE` | Verify a report (`verification_status` → `VERIFIED`) |
| `POST` | `/api/incidents/{incident_id}/reject` | `POLICE` | Reject a pending report (`reason`: `FALSE_REPORT`, `DUPLICATE`, `OTHER`; optional `note`) — closes it and withdraws any hospital pre-alert |
| `POST` | `/api/incidents/{incident_id}/request-hospital` | `POLICE` | Assign and notify the nearest active hospital (no-injury reports) |
| `POST` | `/api/incidents/{incident_id}/resolve` | `POLICE` | Mark incident `RESOLVED` (recorded as *closed without police attendance* when no officers were dispatched; rejected reports return `409`) |
| `POST` | `/api/incidents/{incident_id}/ambulance` | `POLICE` | Disabled for police (returns HTTP `403`; managed by assigned hospital) |
| `POST` | `/api/incidents/{incident_id}/hospital` | `POLICE` | Disabled for police (returns HTTP `403`; managed by assigned hospital) |

### Hospital Operations
| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| `GET` | `/api/hospital/incidents` | `HOSPITAL` | List incidents assigned to the user's hospital |
| `GET` | `/api/hospital/incidents/{incident_id}` | `HOSPITAL` | Read one incident assigned to the user's hospital |
| `POST` | `/api/hospital/incidents/{incident_id}/accept` | `HOSPITAL` | Accept assigned incident (`NOTIFIED` → `ACCEPTED`) |
| `POST` | `/api/hospital/incidents/{incident_id}/decline` | `HOSPITAL` | Decline assigned incident and auto-reassign to next nearest active hospital |
| `POST` | `/api/hospital/incidents/{incident_id}/ambulance/{action}` | `HOSPITAL` | Progress ambulance in order (`request`, `dispatch`, `en-route`, `arrived`, `transporting`, `at-hospital`) |

### Administration
| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| `POST` | `/api/admin/hospitals` | `ADMIN`, `DISTRICT_ADMIN` (own district) | Create a hospital |
| `GET` | `/api/admin/hospitals` | `ADMIN`, `DISTRICT_ADMIN` (own district) | List hospitals (optional `?district=`) |
| `GET` | `/api/admin/hospitals/{hospital_id}` | `ADMIN`, `DISTRICT_ADMIN` (own district) | Read hospital details |
| `PATCH` | `/api/admin/hospitals/{hospital_id}` | `ADMIN`, `DISTRICT_ADMIN` (own district) | Update hospital details or activate/deactivate |
| `POST` | `/api/admin/hospitals/{hospital_id}/users` | `ADMIN`, `DISTRICT_ADMIN` (own district) | Provision a hospital staff account |
| `GET` | `/api/admin/hospitals/{hospital_id}/users` | `ADMIN`, `DISTRICT_ADMIN` (own district) | List staff for a hospital |
| `PATCH` | `/api/admin/users/{user_id}` | `ADMIN`, `DISTRICT_ADMIN` (own district) | Update, reset password, or deactivate a hospital staff account |
| `POST` | `/api/admin/users/{user_id}/link-identity` | `ADMIN` | Link an existing staff profile to a confirmed Supabase identity |
| `GET` / `POST` | `/api/admin/district-admins` | `ADMIN` | List or create district admin accounts |
| `PATCH` | `/api/admin/district-admins/{user_id}` | `ADMIN` | Update district, status, name, or password for a district admin |
| `GET` / `POST` | `/api/admin/police-users` | `ADMIN` | List or create police officer accounts |
| `PATCH` | `/api/admin/police-users/{user_id}` | `ADMIN` | Update status, name, email, or password for a police officer |
| `GET` | `/api/admin/audit-log` | `ADMIN`, `DISTRICT_ADMIN` (own district) | Read administrative audit trail (`?district=`, `?limit=`) |

---

## Project Structure

```text
accivoice-kerala/
├── backend/
│   ├── app/
│   │   ├── models/          # SQLAlchemy ORM models (Incident, User, Hospital, Reporter, AuditLog, Claims, GuestTracking)
│   │   ├── routes/          # FastAPI routers (analyze, auth, incidents, response, hospital, admin)
│   │   ├── schemas/         # Pydantic v2 contracts and validation rules
│   │   ├── services/        # Extraction, priority, language, districts, hospital assignment, auth, email, audit
│   │   ├── config.py        # Pydantic settings
│   │   ├── database.py      # PostgreSQL engine and Alembic schema verification
│   │   ├── main.py          # FastAPI app entrypoint
│   │   ├── seed_admin.py    # Initial state admin CLI seeder
│   │   └── seed_demo_police.py # Demo police CLI seeder
│   ├── data/
│   │   └── emergency_facilities.json
│   ├── migrations/
│   │   └── versions/        # 0001_initial … 0003_district_admin_and_audit, 0004_police_verification, 0005_incident_location_source
│   ├── tests/               # Pytest test suite (29 test files)
│   ├── alembic.ini
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/
│   ├── app/
│   │   ├── (citizen)/       # Witness reporting (/report/*), tracking (/track/[id], /incidents/[id]), reporter login
│   │   ├── control/         # Police control room (/control, /control/incidents/*, /control/login)
│   │   ├── hospital/        # Hospital desk (/hospital, /hospital/incidents/[id], /hospital/login)
│   │   ├── admin/           # Admin console (/admin, hospitals, police, district-admins, audit)
│   │   └── police/          # Redirects to /control
│   ├── components/          # Shared UI, VoiceButton, AccidentSummary, ServiceTracker, Timeline, control/ & admin/
│   ├── lib/                 # api.ts, auth.tsx, admin.ts, mock.ts, http.ts, geo.ts, i18n.tsx, supabase-auth.ts
│   ├── types/               # incident.ts shared TypeScript contracts
│   ├── Dockerfile
│   ├── next.config.ts
│   └── package.json
├── data/
│   └── emergency_facilities.json
├── .env.example
├── .gitignore
├── DEMO.md
├── docker-compose.yml
└── README.md
```

---

## Security & Privacy

Verified security and privacy controls implemented in this prototype:

- **Supabase JWT Verification:** FastAPI validates access tokens against `{SUPABASE_URL}/auth/v1/.well-known/jwks.json` (or explicit `SUPABASE_JWT_SECRET` for legacy HS256), checking signature, issuer, audience (`authenticated`), and expiration.
- **Database-Controlled Authorization:** Application roles (`REPORTER`, `POLICE`, `HOSPITAL`, `ADMIN`, `DISTRICT_ADMIN`), `hospital_id` membership, `district` scope, and `is_active` status are enforced server-side in PostgreSQL. Public `/api/auth/register` only ever creates `REPORTER` profiles.
- **Role & Resource Isolation:** Police cannot alter hospital or ambulance state (HTTP 403); hospitals only access incidents assigned to their `hospital_id`; district admins only access their own district (out-of-scope records return HTTP 404).
- **Reporter Privacy Boundaries:**
  - `GET /api/incidents/{id}/guest-tracking` returns only operational statuses, assigned hospital name, timestamps, and a fixed whitelist of generic event descriptions (`PUBLIC_TIMELINE_EVENTS`). It omits the transcript, reporter contact details, coordinates, vehicle list, injury flag, internal notes, and actor identities.
  - `GET /api/me/incidents` and `GET /api/incidents/{id}` (for `REPORTER`) return operational progress only (`ReporterIncidentProgress`).
  - Reporters never see private patient medical records, diagnoses, treatment details, hospital internal notes, or staff identities.
- **Credential & Token Hygiene:** Guest tracking tokens (30-day expiry) and one-time claim tokens (24h default expiry) are 256-bit random tokens stored only as SHA-256 hashes in PostgreSQL and passed to the browser in URL `#` fragments (so they are not sent in HTTP referrer/access logs) and transmitted via `X-Guest-Tracking-Token` headers.
- **Hospital Data Minimization:** Hospital assignment alerts contain only incident ID, reported location, priority, and approximate distance—omitting reporter contact details and transcript.
- **Witness Contact Is Police-Only:** The witness's name and phone are added only to responses for `POLICE` accounts (so the control room can call back to verify); hospital, admin and district-admin responses never include them (covered by tests).
- **Audit Logging & Secret Hygiene:** Administrative actions record field diffs in `audit_log` with passwords masked as `"changed"`. Secrets are supplied via environment variables and ignored by `.gitignore`.

*(Note: This is a hackathon prototype and is not certified for production emergency-service deployment or clinical/regulatory compliance.)*

---

## Testing

### Backend (`backend/tests/`)
The backend test suite uses `pytest` with **148 collected test cases** across 29 test modules covering transcript extraction, priority rules, language detection, ASR noise normalization, structured corrections, Supabase JWT validation, role & district authorization, police-first verification (verify/reject/request hospital, injury pre-alerts, witness contact visible to police only), hospital assignment/decline reassignment, ambulance progression through hospital handover, closing without police attendance, location source/accuracy, guest tracking, claim tokens, audit logging, and PostgreSQL/Alembic schema migrations.

Run from `accivoice-kerala/backend`:

```bash
python -m pytest
```

> **Database Test Requirement:** Database-backed tests in `backend/tests/conftest.py` create and drop isolated temporary PostgreSQL schemas (`accivoice_test_*`) and require `TEST_POSTGRESQL_URL` (pointing to a disposable PostgreSQL database separate from `DATABASE_URL`; falls back to `DATABASE_URL` when unset). Non-database unit/API tests (such as analysis, extraction, priority, language detection, hospital locator, and JWT verification) run without a live database.

### Frontend (`frontend/`)
Run TypeScript validation and production build checks from `accivoice-kerala/frontend`:

```bash
npm run typecheck
npm run build
```

---

## WISPR × Scaler Hackathon

AcciVoice Kerala was created for the **WISPR × Scaler Hackathon** as a **voice-first civic emergency reporting concept for India**.

In high-stress road incidents across Kerala, witnesses rarely have the time or calm to navigate multi-page English forms. By pairing **Wispr Flow** as the natural, multilingual voice-to-text input layer (Malayalam, Manglish, and English) with AcciVoice's structured extraction, confirmation step, and multi-agency response coordination dashboard, witnesses can speak naturally while responders receive actionable, structured incident data immediately.

---

## Team Contributions

| Team Member | Workstream | Major Contributions |
|---|---|---|
| **[Asiya Muhammed Sali](https://github.com/asiiyaah)** | **Backend** | FastAPI backend, PostgreSQL/Supabase integration, database models and migrations, authentication/authorization, incident APIs and lifecycle, police/hospital/ambulance/traffic workflows, admin functionality, security, testing, and backend Docker configuration. |
| **[Athira V](https://github.com/Athi183)** | **Frontend** | Citizen reporting experience, voice-reporting UI, transcript review and confirmation, incident tracking, police and hospital dashboards, response/timeline views, maps, reusable frontend components, demo/mock presentation, and frontend Docker configuration. |
| **[Fathima Mehrin V S](https://github.com/FathimaMehrinVS)** | **AI / Voice** | Voice-first interaction, Wispr Flow-compatible voice input, transcript handling, Malayalam/English/mixed-language input flow, accident-information extraction, priority classification, transcript analysis, voice confirmation/correction, and browser voice-input fallback where implemented. |

---

## Future Scope

The following capabilities are **not implemented in the current prototype** and represent planned future improvements:

- Integration with official state police dispatch and emergency call systems (e.g., 112 / ERSS)
- Live hospital bed availability and trauma-center integration
- Real-time GPS telemetry and routing for ambulance fleets
- Traffic authority and smart-signal preemption integration
- Road-network geospatial routing and driving-time ETA instead of straight-line Haversine distance
- LLM/NLU-backed multilingual extraction and richer Malayalam dialect handling
- Improved geocoding and landmark resolution across all Kerala districts
- Real-time push notifications / WebSockets replacing polling
- Offline / low-connectivity SMS or queued submission fallback
- Production-grade hardening, SLA monitoring, and regulatory compliance

---

## License

This project is licensed under the [MIT License](LICENSE).
