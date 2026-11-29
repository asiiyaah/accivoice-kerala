# AcciVoice Kerala — Wispr Scalar Pitch Research

**Audit date:** 29 November 2026  
**Repository revision reviewed:** `a5503d8` (`origin/main`) plus the pre-existing local working-tree edits described below.  
**Purpose:** factual source document for a 13-page hackathon pitch deck. This is a product and market audit, not evidence of customer validation, clinical validation, emergency-service integration, or revenue.

## Scope and audit basis

The audit followed the frontend reporting and response flows into the FastAPI routes, services, SQLAlchemy models, settings, migrations, tests, and current project READMEs. No database records were opened. No secrets or environment-file values were read; only checked-in example variable names and code references were inspected. No application tests were run for this report.

The workspace already contained uncommitted changes in `backend/app/services/ai_extraction.py` and `frontend/.env.example` before this audit. They were preserved and not edited as part of the audit. The extraction file includes local Malayalam keyword additions; the environment example locally sets `NEXT_PUBLIC_USE_MOCK=false`. This report describes the workspace as inspected, while identifying source-code capabilities separately from external services that still need configuration.

## 1. Executive summary

AcciVoice Kerala is a prototype for turning a witness's typed or dictated account of a road accident into a structured, human-reviewable incident report, then giving police, an assigned hospital, and the reporter role-specific views of the incident's status. The strongest implemented product loop is **capture text → extract a few fields → let the witness review/correct → persist a report → record role-scoped status updates and a timeline**.

The live application has substantially more code than a static demo: a Next.js witness interface, police control room, hospital desk, admin console, FastAPI API, SQLite/PostgreSQL persistence, Supabase Auth integration, hospital assignment, guest tracking credentials, and optional SMTP delivery. However, emergency coordination remains simulated. The app does **not** call police, ambulance operators, hospitals' clinical systems, 112, or Kerala's 108 service. It does not record or upload audio. The “AI” extraction is a deterministic keyword and regular-expression engine, not an LLM or hosted AI service.

Kerala has a material road-safety problem: the State Planning Board's 2025 Economic Review, citing State Crime Records Bureau data, reports 48,834 road accidents, 3,880 deaths, and 54,796 injuries for 2024. That supports the problem context, not an AcciVoice revenue estimate. The repository contains no customer counts, user research, signed partnerships, pricing, paid deployments, or willingness-to-pay evidence. TAM/SAM/SOM should therefore be presented as a buyer-count and contract-value model to be populated after discovery, not as a made-up rupee figure.

The pitch should describe AcciVoice as a **potential multilingual intake and coordination layer that could complement existing emergency channels**, subject to partner approval and integration. It should not claim faster dispatch, more lives saved, validated Malayalam understanding, or superiority to the existing ERSS-112 system without comparative pilot evidence.

## 2. Problem statement

Road crashes produce time-sensitive information needs: where the crash occurred, which vehicles were involved, whether anyone may be injured, and what help has been requested. A conventional phone or text report can require a witness to communicate these details while stressed, and the witness may have little visibility into what happens after reporting. These are the product hypotheses the prototype addresses; the repository contains no interviews, baseline timing study, or field data proving how often each friction occurs.

The scale is credible: Kerala reported **48,834 road accidents in 2024**, with **3,880 deaths and 54,796 injuries**, according to the Kerala State Planning Board's Economic Review 2025, citing SCRB. Two-wheelers represented **19,004 (38.9%)** of 2024 accidents in the same review. These are annual statewide incident counts, not the number of AcciVoice users or a software market size. [Kerala State Planning Board, Economic Review 2025 — Road Safety](https://spb.kerala.gov.in/economic-review/ER2025/111.php?pid=111) (accessed 29 Nov 2026).

India already has the Emergency Response Support System (ERSS) around 112. The Ministry of Home Affairs describes a state-centric platform that receives reports over multiple channels and forwards actionable incidents to dispatchers. Kerala's Health Department operates the KANIV-108 ambulance project. AcciVoice must work with, hand off to, or clearly defer to these channels; the current code integrates with neither. [MHA ERSS](https://www.mha.gov.in/emergency-response-support-system-erss) · [Kerala Health Department — KANIV-108](https://health.kerala.gov.in/ambulancedetails) (accessed 29 Nov 2026).

## 3. Product and solution

The product lets a witness enter a report by typing or by dictation that places recognized text into the browser's report field. The system analyzes that text, shows the interpreted location, vehicles, injury, blockage, and priority, and allows voice or text corrections before submission. It then persists an incident and exposes distinct reporter, police, hospital, and admin experiences.

The actual value proposition is a structured intake and status workflow, not an automated emergency dispatcher. The witness must review and submit the report. Police and hospital users must take actions in their consoles. All service actions change AcciVoice's own state and timeline only.

### What could distinguish the concept

- A witness-oriented, short report flow with a review-and-correct step before persistence.
- Malayalam-script, Manglish, and English input are considered in the UI and in deterministic extraction rules.
- A single incident record can be viewed by several operational roles, with a restricted reporter status view.
- The prototype models hospital acceptance/decline and sequential reassignment, instead of presenting an unconfirmed “hospital dispatched” as fact.

These are product design choices, not demonstrated outcome advantages. ERSS-112 already describes multi-channel intake and dispatch coordination. The defensible pitch is a possible **front-end intake, language, and visibility layer** for existing response operations, pending interoperability and user validation.

## 4. Target users

| Role | Current product use | Buyer status |
| --- | --- | --- |
| Accident witness / citizen | Dictates or types, reviews/corrects, submits, and follows status or a secure guest link | End user; no consumer pricing or payment flow exists |
| Police/control-room staff | Views incidents; updates police and traffic status; resolves cases; reviews proposed voice updates | Potential institutional buyer/operator; no department is shown as a customer |
| Hospital staff | Views incidents assigned to their hospital; accepts/declines; requests and updates ambulance workflow | Potential institutional buyer/operator; no hospital partnership is evidenced |
| Hospital administrator | Creates hospitals and hospital staff accounts, toggles active state, maintains contact and coordinates | App role, not evidence of a contracted administrator |
| Ambulance operators | No dedicated account, fleet model, live location, or external integration is present; hospital staff operate the prototype ambulance status sequence | Future stakeholder, not a current directly served user |
| Government, road-safety and emergency institutions | Could sponsor, authorize, procure, or integrate a pilot | Prospective stakeholders only; no commitments are evidenced |

The incident-create contract requires a witness name, phone number, and email. Starting a report does not require signing in, but this contact requirement is a material adoption and privacy consideration.

## 5. End-to-end workflow

1. **Capture.** The witness opens `/report/listening`. A text area accepts manual text. The UI has a language selector and `VoiceButton` based on browser `SpeechRecognition`/`webkitSpeechRecognition`; the selected UI locale is Malayalam (`ml-IN`) or Indian English (`en-IN`). The UI also keeps the text field focused for optional third-party dictation such as Wispr Flow.
2. **Transcribe.** Transcription is client-side. No audio-upload endpoint exists; `POST /api/analyze` accepts JSON text only. The app does not select or configure the cloud service, if any, used internally by a browser's speech-recognition implementation.
3. **Analyze.** `frontend/lib/api.ts` calls `POST /api/analyze` in live mode. `backend/app/routes/analyze.py` runs deterministic extraction, returns location, vehicles, injury/blockage booleans, priority, language, missing fields and uncertain fields, and does not write an incident. The witness can append corrections and send the analysis again.
4. **Review.** `/report/review` displays the extraction and supports correction. A missing or unknown location blocks final submission. Corrections are attached to the transcript or submitted as structured edits. The person remains responsible for confirmation.
5. **Location/contact.** `/report/details` collects required name, phone and email. `LocationChip` requests browser geolocation only on user action or reuses previously granted permission. The frontend can also map a finite set of known place names to fixed coordinates. Unknown place names can be submitted without coordinates.
6. **Persist.** `POST /api/incidents` creates the database record and timeline entry. It is guest-accessible, but an optional signed-in reporter can be linked. Coordinates are nullable. If coordinates exist, the backend finds the nearest active, located hospital from the admin-managed hospital table using straight-line Haversine distance, marks it notified, and tries an email alert.
7. **Coordinate in the app.** Police users can update police and traffic status and resolve an incident. The assigned hospital can accept/decline; a decline attempts reassignment to the next nearest eligible hospital. After acceptance, hospital staff can move the prototype ambulance status through requested, dispatched, en route, and arrived. These are state transitions in AcciVoice, not live dispatches.
8. **Track.** Signed-in reporters can see linked reports. Guests receive an incident-specific tracking link and may see a restricted status/timeline without an account. The guest token is hashed in the database and expires after 30 days; the raw token is included in a URL fragment and submitted in a request header. The default email mode is `mock`, so a real guest email is not delivered until SMTP is configured. In live mode, the UI currently says “Tracking link sent” even when backend `EMAIL_MODE=mock`; that statement must not be treated as proof of delivery.

If someone is in immediate danger, the prototype itself advises contacting emergency services; it does not replace a call to 112/108.

## 6. Implemented vs partially implemented vs planned features

“Implemented” here means code exists and the local project describes a functioning path. It does not imply production reliability, external partner operation, or field validation.

### A. Implemented in code

| Feature | Evidence in repository | Boundary |
| --- | --- | --- |
| Citizen report, review, correction, details, submit and status screens | `frontend/app/(citizen)/report/*`, `frontend/components/AccidentSummary.tsx`, `frontend/lib/report-store.tsx` | A UI flow; transcription quality and field extraction need language-specific validation |
| Transcript analysis endpoint | `POST /api/analyze`; `backend/app/routes/analyze.py`, `backend/app/schemas/analysis.py`, `backend/app/services/ai_extraction.py` | Text-only deterministic rules. No incident is persisted here and no AI model is called |
| Structured corrections | `backend/app/services/correction_service.py`, `AnalysisCorrections`; frontend `withCorrection` in `frontend/lib/api.ts` | Validates supported fields, applies edits and recalculates priority; recognition of free-form corrections still depends on rules |
| Incident persistence and timeline | `POST /api/incidents`, `GET /api/incidents/{id}`; `backend/app/routes/incidents.py`, `backend/app/models/incident.py` | Persists to configured database; no emergency-service dispatch |
| Role-controlled police operations | `backend/app/routes/response.py`, `backend/app/routes/dependencies.py`; frontend `frontend/app/control/` | Police/traffic status and resolution are app actions. Hospital/ambulance write routes are intentionally denied to police |
| Hospital desk, acceptance/decline and reassignment | `backend/app/routes/hospital.py`, `backend/app/services/hospital_service.py`, `frontend/app/hospital/` | Uses manually configured hospital records and straight-line distance; no hospital HIS or ambulance network connection |
| Admin hospital/user management | `backend/app/routes/admin.py`, `backend/app/schemas/hospital.py`, `frontend/app/admin/` | Requires live credentials and configured Supabase service role for external staff account operations |
| Supabase Auth and API role checks | `frontend/lib/supabase-auth.ts`, `frontend/lib/auth.tsx`, `backend/app/services/auth.py`, `backend/app/routes/dependencies.py` | Code is present; a real Supabase project and role provisioning are required for live use |
| Guest/reporter tracking and claim flow | `backend/app/services/guest_tracking.py`, `GuestTrackingCredential`, `IncidentClaim`, `/api/incidents/{id}/guest-tracking`, `/api/auth/claim*` | Secure link delivery depends on real email configuration; guest view is intentionally restricted |
| SQLite local persistence and PostgreSQL migration path | `backend/app/database.py`, `backend/migrations/`, `backend/alembic.ini` | SQLite initializes locally. PostgreSQL production schema requires `alembic upgrade head`; no hosted app deployment target is defined |
| Optional outbound email abstraction | `backend/app/services/email.py`; `EMAIL_MODE`, `SMTP_*` | `mock` is the default and does not deliver; real SMTP vendor, account, deliverability and cost are unspecified |
| Maps and nearby facilities display | `frontend/components/control/Map.tsx`, `OpenStreetMapMap.tsx`, `IncidentMap.tsx`, `backend/app/services/location_service.py` | Map display works through OSM tiles or optional Google Maps; nearby demo facilities are static, not live feeds |

### B. Partially implemented or requiring validation

| Feature | Why it is partial / what to validate |
| --- | --- |
| Malayalam, Manglish and English reporting | UI and pattern code exist, but transcription is delegated to browser support or optional Wispr Flow. The extractor is finite keyword/regex logic, not broad language understanding. Inflection, code-switching, noise, dialect, names and medical severity need a gold-labelled set and native-speaker review. The local workspace has uncommitted Malayalam pattern additions; no field evaluation is documented. |
| Voice recording/transcription | Browser Web Speech API code is included, but supported browsers/providers and whether audio is processed locally are not controlled or recorded by AcciVoice. Wispr Flow is a manual third-party app that types into the focused field, not an integrated SDK. No audio upload, transcription webhook, or text-to-speech exists. |
| Location recognition and pinning | Backend extraction recognizes a finite set of known names and phrase patterns; frontend coordinate lookup is a different finite map. Device GPS is the main general coordinate route. There is no geocoding provider or nationwide place/address resolution. Validate exact-point accuracy, GPS permissions, stale/off-site reporter positions, and unknown locations. |
| Nearby facility data | `/api/facilities/nearby` reads `backend/data/emergency_facilities.json` demo fixtures. Auto-assignment instead uses active hospital records created through admin. Verify these records are real, current, authorized, correctly geocoded and staffed before any pilot. |
| Priority | Deterministic phrases classify `CRITICAL`, otherwise injury/blockage `HIGH`, otherwise `MEDIUM`. The rules are unvalidated and are not clinical triage. False negatives and false positives need explicit policy, human review and incident escalation handling. |
| Live Supabase Auth/PostgreSQL | The SDK, JWT verification, service-key operations, PostgreSQL driver, and migrations exist. They require project setup, secrets, migrations, policies, backups and operational checks. This audit did not access a Supabase project or verify a live deployment. |
| Email delivery and guest tracking | SMTP implementation is generic and best-effort. The default in-memory mock captures messages only inside the process; it does not send email. Verify mail provider, domain authentication, bounce handling, token delivery and expiry user experience. |
| Google Maps and OSM | The Google map loader is conditional on a public browser key. Otherwise Leaflet loads standard OSM tiles. No map account/key status or production traffic policy was verified. OSM's community tile servers are best-effort and policy-limited. |
| Emergency operations | The app has role-based status workflows and tests documented by the project, but no interconnection, control-room acceptance, service-level agreement or live incident procedure is evidenced. |
| Current build/test claims | `frontend/README.md` says a prior check passed (typecheck/build, 102 backend tests and access checks) on 29 Nov 2026. This audit did not rerun those checks and does not independently confirm the reported test environment. |

### C. Not implemented in the inspected repository (treat only as proposed roadmap)

- A hosted AI/LLM model or production inference provider for incident extraction.
- AcciVoice-owned audio capture/upload, a transcription provider integration, or text-to-speech.
- A validated, reliable Malayalam/Manglish speech-to-structure product claim.
- A direct 112 ERSS, Kerala 108, police CAD, ambulance dispatch, hospital HIS/EMR, or traffic-control integration.
- Live ambulance GPS/fleet inventory, road travel-time routing, and verified facility availability.
- General address/geocoding coverage across Kerala or India.
- Confirmed partnerships, customers, paid subscriptions, production usage, outcome measurements or market traction.
- A named production frontend/backend hosting provider, deployment workflow, uptime/SLA plan, or operations on-call process.
- A business model already offered to customers or a price list.

No separate product roadmap was found in the inspected repository. The roadmap in section 14 is therefore a recommendation, not a statement of team commitment.

## 7. Technical architecture

```text
Witness/browser
  ├─ Web Speech API or external dictation app → text field
  ├─ Next.js report UI → POST /api/analyze (transcript text)
  ├─ witness review/correction → POST /api/incidents (confirmed fields + contacts + optional coordinates)
  ├─ reporter browser state / Supabase Auth client
  └─ map display: Google Maps JS (optional key) OR Leaflet + OSM tiles
          │ HTTP JSON + optional Supabase bearer token
          ▼
FastAPI
  ├─ deterministic extraction + correction/priority rules
  ├─ role authorization from verified Supabase JWT + application DB user
  ├─ incident, reporter, claim, hospital, credential and timeline services
  ├─ nearest active DB hospital by Haversine distance; best-effort email alert
  └─ static demo facilities endpoint
          │ SQLAlchemy + psycopg / SQLite
          ▼
SQLite for local use OR PostgreSQL (documented Supabase deployment option)
```

Frontend stack in `frontend/package.json`: Next.js 15, React 19, TypeScript, Tailwind CSS 4, `@supabase/supabase-js`, Leaflet and React Leaflet. Backend dependencies include FastAPI, Pydantic Settings, SQLAlchemy, Alembic, psycopg 3 and PyJWT. The backend uses Supabase Auth endpoints/JWKS for identity; its application data path is SQLAlchemy/PostgreSQL, not the Supabase Data API.

`DATABASE_URL` defaults to local SQLite. For PostgreSQL, migrations are in `backend/migrations/` and the startup path checks the applied Alembic head. Supabase is documented as a PostgreSQL/auth provider; it is not an application hosting provider in the repository. No Dockerfile, Vercel configuration, Render service manifest, CI deployment workflow or named backend/frontend host was found.

## 8. Third-party dependency inventory

| Dependency | Actual provider | Purpose in code | Current status | Free-tier / pricing information to verify | Availability risk | Fallback |
| --- | --- | --- | --- | --- | --- | --- |
| Browser `SpeechRecognition` / `webkitSpeechRecognition` | Browser implementation; no provider selected by AcciVoice | Optional fallback speech-to-text into text field (`frontend/components/VoiceButton.tsx`) | Code present; capability depends on browser/device and permission | No app-level price is established; provider, processing location, language coverage and terms are browser-dependent | Browser support, network, permission or provider behavior can vary; no service SLA controlled by project | Manual text entry; optional external dictation |
| Wispr Flow | Wispr Flow desktop/mobile product, used manually by a user | Types dictation into the focused text area (comments/docs only; no app SDK/API call) | Optional/manual, not an application integration | Official plans currently list Free with limited dictation, Pro at $15/user/month or $144/year (USD card list), Growth options at $23/$33 per seat/month and custom Enterprise; regional currency/terms need checkout confirmation | User must install, authorize mic, accept its privacy/processing terms and keep account/service available. Malayalam and mixed Manglish accuracy must be demonstrated; a “100+ languages” marketing statement is not a per-language benchmark | Manual typing; browser speech if supported |
| Incident extraction rules | No external provider/model | Extracts location, vehicle, injury, road blockage, language label and priority | Implemented as deterministic Python regex/keyword rules in `backend/app/services/ai_extraction.py` | No model API cost in current code | False extraction, incomplete patterns and dialect errors; rules require maintenance | Witness review/correction, then human confirmation. No LLM fallback exists |
| Language detection | Local Python heuristic (`backend/app/services/language_service.py`) | Labels Malayalam when Malayalam script appears, Manglish by a short hint set, otherwise English/unknown | Implemented; not a classifier service | No provider fee | Script is not the same as language; romanized Malayalam and mixed language may be mislabelled | Best-effort label; human text review |
| Supabase Auth | Supabase Auth; `@supabase/supabase-js` client, backend JWKS/admin Auth endpoints | Signup/sign-in, session refresh, JWT verification and staff identity provisioning | Code/configuration present; live project not audited | Supabase pricing page currently lists Free at $0 with 50k MAU and Pro from $25/month; verify current region, usage and limits | Project outage, auth configuration, key/redirect errors, quota/plan changes | Mock role accounts for demo only; no production identity fallback |
| PostgreSQL | Supabase PostgreSQL is the documented production option; local default is SQLite | Durable incidents/users/hospitals/events and migrations | SQLAlchemy/psycopg and Alembic support; no production database credentials or live instance verified | Included in Supabase account plans/compute with usage limits and potential paid plan; estimate based on storage, compute, egress, backups and availability needs | Database region/availability, connection-pool sizing, migration errors and backup/restore; free projects can pause | SQLite for local development only, not a production HA substitute |
| Google Maps JavaScript API | Google Maps Platform | Optional incident/control-room map when `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` is set | Code loads dynamic map script; no key is checked or required | India-eligible pricing is SKU-based; current sheet shows 70k free monthly Dynamic Maps events per SKU, then $2.10/1k up to 5m, then lower tier pricing. Confirm current eligibility and billing | Billing/key restrictions, quotas, outage, sudden usage and public-key misuse; client key is visible and must be HTTP-referrer/API restricted | OpenStreetMap tiles via Leaflet if key is absent |
| OpenStreetMap standard raster tiles | OpenStreetMap Foundation tile service (`tile.openstreetmap.org`) with OSM data | Default map fallback (`frontend/components/control/OpenStreetMapMap.tsx`) | Implemented and attribution is rendered | OSM data is free to use subject to licensing; OSMF's public tile servers are donation-funded and not an unlimited free commercial SLA | Best-effort, may block heavy use without notice; usage must follow attribution, caching, referer and no-bulk-download rules | Restricted Google Maps path if configured; otherwise select a commercial OSM tile vendor or host tiles before scale |
| Geocoding / place search | None found | No external geocoder is called | Not implemented; app uses fixed lookup tables, extraction patterns and device geolocation | No current cost | Unknown/unusual location cannot be reliably resolved; wrong guessed pin can misroute a response | Keep coordinates nullable and ask for a pin/recognized location; if adding a provider, obtain explicit user confirmation and assess per-request costs |
| Email/SMTP | Generic SMTP protocol; no vendor named | Guest tracking/claim confirmations and hospital assignment emails (`backend/app/services/email.py`) | Default is in-memory `EMAIL_MODE=mock`; SMTP option exists but is unconfigured in repository | Provider pricing, sending limits and domain requirements remain unknown | Delivery/bounce/spam delays, credentials, outbound network blocks; current mock mode sends nothing | UI/local status and account tracking; configure a contracted SMTP provider for real email |
| 112 ERSS / Kerala 108 | Existing Government of India / Kerala response systems | No API/phone integration in code; relevant stakeholder and complementary service | Not an AcciVoice dependency or connected service | Integration cost/terms require institutional discovery | Authorization, procurement, technical interfaces, liability and operational readiness | Current prototype only simulates response status; urgent cases must use existing emergency channels |
| Hosting | No named hosting vendor or deployment files found | Would run Next.js, FastAPI and database in a deployment | Local run instructions exist; production host unspecified | Must price frontend host, persistent API compute, database, logs, backups, email, DNS and monitoring after architecture selection | Outage, regional availability, network/security configuration, backups and operational response | No production fallback evidenced |

**Pricing notes.** Prices below are dated snapshots, not a budget. All provider pricing should be rechecked before a deck is published or a pilot is procured. Google lists prices per 1,000 billable events, and India pricing is eligibility-dependent; the app currently does not call Google Geocoding. OSM's public tiles have no standard commercial SLA. Wispr Flow's listed seat price is the user's optional dictation cost, not a cost incurred by AcciVoice's backend.

## 9. API/model/provider pricing and risk assessment

### Provider cost snapshot (checked 29 Nov 2026)

| Service | Repository use | Official snapshot | Cost interpretation |
| --- | --- | --- | --- |
| Wispr Flow optional dictation | Not integrated; a person may use it to type into the field | Official help/pricing pages list Free limited dictation, Pro $15/month or $144/year per user, Growth dictation-only $23/month or $216/year per seat; Enterprise custom. | Could create a per-witness or staff expense and an extra setup step. Regional currency and final checkout terms vary. Do not make a paid personal app a hidden requirement for citizen access. |
| Supabase | Auth, JWT identity; PostgreSQL is documented production data store | Pricing page: Free $0 with 50,000 MAU, 500 MB database and 5 GB egress; free projects pause after 1 week inactive. Pro starts at $25/month with additional usage/compute charges. | Plausible prototype tier; not evidence production has an SLA or meets institutional security requirements. Add database compute, egress, backup, retention and monitoring to a real forecast. |
| Google Maps Platform (India pricing eligible) | Optional JS map only; no geocoder, places or routes calls found | Dynamic Maps: 70,000 monthly free events per SKU; $2.10/1,000 events from 70,001 to 5m. Geocoding: 70,000 free; $1.50/1,000 from 70,001 to 5m. | Geocoding cost is hypothetical because not used. Actual spend depends on SKU/event rules and billing eligibility. Use key restrictions, quotas and budget alerts. |
| OSMF public raster tile server | Default map display | No metered price published on the tile policy page; service is donation-funded, best-effort, and may block inappropriate/heavy use. | “Free data” does not mean guaranteed/free unlimited tile hosting. Commercial scale needs a tile vendor or self-hosting budget. |
| SMTP | Optional outbound mail | No provider selected; pricing cannot be established from repo evidence. | Estimate after comparing per-message pricing, domain verification, transactional email deliverability, regional residency and contractual terms. |
| AI/LLM | None used | No model/provider or model key/configuration in current code. | Current extraction inference cost is local CPU only; this does not provide LLM-level language coverage. Any future provider spend is unpriced and should be budgeted only after model selection and a measured quality benchmark. |
| Application hosting | No provider selected | No deployment manifest or host pricing in repository. | Requires architecture and SLA choices before a reliable monthly estimate can be made. |

Official references: [Wispr Flow plans and pricing](https://docs.wisprflow.ai/articles/9559327591-flow-plans-and-what-s-included) · [Supabase pricing](https://supabase.com/pricing) · [Google Maps India pricing](https://developers.google.com/maps/billing-and-pricing/pricing-india) · [Google Maps India billing FAQ](https://developers.google.com/maps/billing-and-pricing/india) · [OSM tile usage policy](https://operations.osmfoundation.org/policies/tiles/). Accessed 29 Nov 2026.

## 10. TAM, SAM and SOM

### What can be stated today

Kerala recorded 48,834 road accidents in 2024. This is a credible **annual incident-volume context**, not a software revenue pool. No repo evidence establishes the share of those accidents that could use an app, the number of institutional buyers, procurement budgets, current reporting costs, willingness to pay, deployment price, or contract conversion. Do not multiply accident counts by a guessed price and call that TAM.

### Buyer-based sizing framework

| Layer | Scope definition | Calculation to perform | Data needed before publishing a value |
| --- | --- | --- | --- |
| TAM | All Kerala public/institutional buyers that could lawfully procure or sponsor a connected intake/coordination service, plus eligible hospital/EMS operator customers if those are separate buyers | `eligible buyer organizations × annual contract value by buyer type`, avoiding double-counted seats/locations | Official counts of police districts/control rooms and relevant budget owners; facility/EMS operator counts; procurement authority map; price interviews and comparable procurement awards |
| SAM | Buyers in regions with incident workflow readiness, connectivity, referral protocols, staffing, facilities and willingness to pilot | `ready buyers in serviceable regions × validated annual contract value`, filtered to integrations the product can support | District-level SCRB accident data, mapped service catchments, digital readiness, partner interviews, hospital/ambulance capacity, required integrations, approved procurement routes |
| SOM | Contracts that this team can realistically sign and support over the chosen 12–24 month horizon | `reachable buyers won × pilot/contract value`, constrained by implementation and support capacity | Named sales owner, procurement cycle, pilot sponsor, acceptance criteria, delivery capacity, budget confirmation and signed agreement. None are in the repo. |

### Pilot-market recommendation

Start with a **bounded Ernakulam/Kochi corridor** as a technical validation candidate, not as a proven top market. The repository's known places and sample facility points are concentrated around Kochi. Kerala's Economic Review reports Ernakulam held the state's largest registered motor-vehicle population in 2024 (23.72 lakh in the 2025 review). That supports implementation fit and an initial stakeholder search; it does not prove highest accident incidence. The same review says Thiruvananthapuram recorded the most road fatalities in 2024 (484), so final pilot location should be chosen with the State Police/Health partners using district-level crash data and partner readiness, not the demo coordinates alone. [Economic Review 2025](https://spb.kerala.gov.in/sites/default/files/2026-01/ER%202025%20Volume1%20Eng%20final.pdf) (accessed 29 Nov 2026).

No numerical TAM/SAM/SOM should appear in the pitch until the founding team gathers the buyer counts and price evidence in the table above. A clear slide can show this formula and label all inputs “to validate.”

## 11. Business model (proposed, not current revenue)

| Model | Who could pay | What they would receive | Why they might pay | Pricing structure to test | Adoption challenges |
| --- | --- | --- | --- | --- | --- |
| Government/institution license | State/district department, control-room owner or approved public-sector integrator | Managed intake, configured workflows, role access, audit/reporting, integration and support | More consistent reports and visibility across already-authorized operations; these benefits must be measured | Annual district/control-room license or funded pilot + implementation/support; no price established | Procurement cycles, approvals, integration to ERSS/CAD, data residency, accountability, accessibility and service-level requirements |
| Hospital subscription | Hospital group or individual hospital | Hospital inbox, acceptance/decline, reassignment workflow, incident context and reporting | A prioritized, structured notification could reduce manual intake burden if it is accurate and fits operations | Annual site subscription, possibly with onboarding/support tiers | Hospitals may not be the right payer if public coordination creates value elsewhere; duplicates existing systems; staff capacity and false alerts |
| Ambulance operator subscription | Public or private ambulance operator | Verified requests, dispatch workflow, unit/availability view if later built | Operational routing and demand visibility could be useful only with a connected fleet and real availability | Per operating region/fleet or dispatch seat; no current fleet feature exists | No live operator integration or unit model; public service authority; safety and dispatch liability |
| Enterprise integration/support contract | Government IT integrator, insurer/road-safety program, health network | APIs, deployment, security review, custom integration, training and ongoing support | Integration and support are necessary to operate safely in real institutions | One-time integration plus annual maintenance/support | Custom work can dominate margin; requires security audit, procurement rights, ongoing operations and partner dependencies |
| Citizen subscription/ads | Not recommended as initial model | Would charge or monetize a witness-facing emergency report | Misaligned with access and trust for emergency reporting | No price proposed | Equity, privacy, trust and emergency-access concerns |

The repository contains no billing code, contract terms, paying customer records, or partnerships. The first commercial question is who owns the workflow and budget—not what the app should charge.

## 12. Competitive landscape

| Category | Existing or adjacent option | Relationship and AcciVoice gap |
| --- | --- | --- |
| National emergency calling/coordination | ERSS-112, described by MHA as a state-centric multi-channel intake and dispatcher platform | Existing public infrastructure. AcciVoice should complement it or integrate only with authorization; it is not presently connected and should not ask users to substitute it for 112. |
| Ambulance access | Kerala Health Department's KANIV-108 service | Existing emergency access. AcciVoice does not call, route to, or dispatch 108. |
| Accident/road-safety reporting applications | State and central road-safety apps, helplines and public web forms (specific competitors must be mapped during founder discovery) | Complementary/competitive depending on workflows. Repo gives no evidence of a formal competitor review; do not say “no competitors.” |
| Police CAD/control room | Existing state police call-taking and dispatch processes | AcciVoice has an internal police console, but no CAD integration, unit availability, dispatch acknowledgement protocol or SSO linkage to police systems. |
| Hospital HIS/EMR and emergency desks | Hospital operational systems and manual phone coordination | AcciVoice has an isolated hospital desk; it does not integrate with patient or hospital records. Do not pitch it as an EMR or medical-triage system. |
| Fleet/ambulance dispatch software | Public/private operator tools, where present | AcciVoice has only incident statuses and mock facility points, not fleet dispatch or vehicle tracking. |

**Potential differentiation to test:** voice-first capture, structured human review, multi-role incident status, and a reporter-facing restricted timeline. **Not yet proven:** improved response time, better language performance, higher completion, lower workload, or unique functionality versus current government systems.

## 13. Go-to-market strategy

### Phase 1 — Validate before connecting live operations

- Interview witnesses, police call-takers/control-room staff, ambulance coordinators and hospital emergency-desk staff in candidate districts.
- Run consent-based tests of Malayalam script, romanized Manglish, English and code-switching. Build a reviewed transcript set and measure fieldwise extraction precision/recall and severity-class errors.
- Compare typed, browser-dictated and manually inserted Wispr transcripts; test common device/browser combinations and microphone permissions.
- Measure location resolution from spoken landmark, manually pinned point and GPS. Track errors in meters and wrong-facility assignments; never silently promote a broad place name to an exact scene point.
- Map current 112/108 and police/hospital operating procedures before deciding whether AcciVoice sits before, beside or inside an existing workflow.

### Phase 2 — Controlled, non-dispatch pilot

- Candidate: a small Ernakulam/Kochi corridor with one willing institutional sponsor, one designated police/control-room team, and a small set of participating, geocoded hospitals. Ambulance representation should be included even if the first software integration is only a shadow workflow.
- Get written institutional authorization, data-sharing terms, staff training, incident escalation rules, approved test data, privacy notice/consent, retention period, security review and a named operational owner.
- Begin with **shadow mode**: compare AcciVoice output against existing processes without triggering real dispatch. Keep a human reviewer between the app and every action.
- Pilot gates: accuracy thresholds and acceptable false-negative limits approved by stakeholders; successful handoff under test; no unauthorized access; tested outage/manual fallback; verified email or alternate alert delivery; documented incident ownership.

### Phase 3 — Institutional adoption

- Approach state/district Police, Health, ERSS owners, hospital groups, ambulance coordinators and approved government IT integrators only after the pilot sponsor identifies the procurement and technical route.
- Present measured workflow impact, field errors, security/privacy posture, uptime, training cost, integration plan and total cost of ownership.
- Build only the integrations the partner authorizes (e.g. incident acknowledgement or hospital inbox). Avoid claiming operational readiness from a demo console.

### Phase 4 — Expansion

- Reuse a Kerala integration and operations playbook district-by-district after confirming facility data, local dialects, staffing, CORS/network constraints and partner workflows.
- Consider expansion outside Kerala only after language/market discovery, policy review, procurement research and localization for each state.

### Pilot KPIs (measure against a baseline; set target values with partners)

- Transcript completion and abandonment rate, by language and input method.
- Field-level precision/recall for vehicle, injury, blockage and location; critical/severe-case under-triage rate must be separately reviewed.
- Exact location/coordinate accuracy and share of reports eligible for nearest-hospital assignment.
- Time from report start to submitted incident; time from submission to authorized human acknowledgement; compare with existing process.
- Hospital notification delivery and acceptance/decline rates; reassignment completion; duplicate/missed notification rate.
- Guest tracking email delivery, open/link success, and status freshness.
- Role-access failures, incident response to security events, system availability, p95 API latency, and manual-fallback use.
- Staff workload and witness comprehension/satisfaction using a consistent survey method.

No numeric target is evidenced in the repo; avoid setting investor-facing success numbers until partner baselines and safety thresholds are agreed.

## 14. Product roadmap (recommendations only)

1. **Trust and correctness:** create a native-speaker reviewed Malayalam/Manglish/English dataset; fix vehicle/medical phrase coverage; test negation, uncertainty, corrections, mixed scripts and noisy ASR. Define a transparent severity policy with clinical and emergency-response advisors.
2. **Location safety:** distinguish GPS position from crash location; add user-confirmed map pinning; evaluate candidate geocoder vendors and local place dictionaries; ensure unknown location is explicitly unconfirmed and cannot silently drive dispatch.
3. **Operational handoff:** choose authorized interfaces and acknowledgement semantics with one pilot institution; maintain a manual 112/108 fallback and prevent duplicate or phantom dispatch status.
4. **Reliable notifications:** select SMTP provider, verify domain, delivery/bounce handling, token expiry and guest fallback. Correctly show “sent” only after confirmed provider acceptance.
5. **Security and operations:** threat model PII/transcripts/location, review hospital transcript exposure, agree retention/deletion, rate limiting, monitoring, backup/restore, key rotation, incident handling and production support.
6. **Production deployment:** select frontend/API/database hosts, environments, migration gates, monitoring/SLA, deployment pipeline and disaster recovery only with a defined buyer requirement and budget.
7. **Commercial validation:** interview budget owners, define procurement path, run a paid or funded pilot only after evidence and approvals, then validate pricing and expansion economics.

## 15. Risks and mitigation

| Risk | Why it matters here | Mitigation before a live pilot |
| --- | --- | --- |
| API or usage cost increase | Google map usage is metered; Supabase usage/compute can exceed free limits; SMTP is not yet selected | Start without Google where feasible, restrict keys, set quotas/budget alerts, forecast per incident, monitor plan limits, and price provider costs into contracts |
| Provider outage or rate limit | Browser transcription, maps, Supabase Auth, database, SMTP and OSM tiles are external dependencies | Document degraded modes, user-visible errors, manual emergency fallback, retries/idempotency where appropriate, monitoring and provider escalation paths |
| Malayalam/Manglish transcription errors | Dictation provider is not controlled or benchmarked; mixed speech can alter critical details | Test languages/dialects/devices with native speakers; preserve editable transcript; require confirmation; never silently auto-dispatch |
| Extraction and priority errors | Current parser uses limited rules; seriousness is not medically calibrated | Treat output as draft, display uncertainty, measure false negatives, implement human review and clinically/operationally approved escalation policy |
| Wrong location | Fixed alias-to-coordinate mapping can approximate a named locality, not necessarily a crash scene; GPS may be unavailable or point to reporter | Ask for a user-confirmed pin or explicit landmark; distinguish reporter GPS from crash location; test coordinate error; keep nullable values rather than inventing |
| Privacy and security | The system stores names, phone, email, transcript, location and injury indicators. Incident responses to police/hospital use `IncidentOut`, which contains the transcript; transcript text may itself disclose PII. Supabase sessions persist in the browser. | Data inventory and minimization; clearly disclose collection; review hospital transcript need; minimize localStorage; retention/deletion controls; TLS; role-scope review; secret management; logging review; rate limits; penetration/security assessment and approved data processing terms |
| Emergency-response liability | A user could confuse an AcciVoice status with actual dispatch; UI currently says responses are simulated and no real service is contacted | Keep this notice prominent; avoid “help is dispatched” unless receipt is confirmed by the actual authority; design acknowledgement states and fallback instructions; obtain legal/operational review |
| Guest email not delivered | Default `EMAIL_MODE=mock` captures messages in process only, while the live UI can say a tracking link was sent | Configure and test a real SMTP service before promising email; provide an on-screen or alternative secure tracking path; make UI wording reflect delivery result |
| Hospital data quality | Auto-assignment depends on active DB hospital rows with correct coordinates; demo facility JSON is separate | Partner-verified directory, owner, service coverage, availability and update process; gracefully handle no eligible hospital |
| Institutional adoption | 112/108 and existing workflows already exist; integrations/procurement and authority need approval | Position as complementary; secure a named sponsor, shadow pilot, interface agreement and procurement analysis before broad claims |
| Scalability/operating cost | No hosting, monitoring, on-call, fleet, database sizing or SLA plan is present | Define per-district capacity, environment separation, load tests, backups, recovery targets, on-call owner, security patches and total cost of ownership |
| OSM tile availability/terms | Public OSMF raster service is best-effort, donation-funded and may block heavy use | Respect attribution/cache/use rules; no bulk downloads; budget for commercial OSM tiles or self-hosting before commercial traffic |

This is a product risk register, not a completed legal, clinical or cybersecurity certification.

## 16. Evidence and source references

### Repository evidence

| Topic | Source files |
| --- | --- |
| Product claims and run modes | `README.md`, `frontend/README.md`, `backend/README.md` |
| Speech input and languages | `frontend/components/VoiceButton.tsx`, `frontend/app/(citizen)/report/listening/page.tsx`, `backend/app/services/language_service.py` |
| Extraction, correction and priority | `backend/app/routes/analyze.py`, `backend/app/schemas/analysis.py`, `backend/app/services/ai_extraction.py`, `backend/app/services/correction_service.py`, `backend/app/services/priority_service.py` |
| Citizen flow, coordinate and contact handling | `frontend/app/(citizen)/report/review/page.tsx`, `frontend/app/(citizen)/report/details/page.tsx`, `frontend/components/LocationChip.tsx`, `frontend/lib/geo.ts`, `frontend/lib/api.ts` |
| Incidents, role API and hospital flow | `backend/app/routes/incidents.py`, `backend/app/routes/response.py`, `backend/app/routes/hospital.py`, `backend/app/routes/admin.py` |
| Models, data and migrations | `backend/app/models/`, `backend/app/database.py`, `backend/migrations/`, `backend/data/emergency_facilities.json` |
| Auth and tracking | `backend/app/services/auth.py`, `backend/app/routes/auth.py`, `backend/app/routes/dependencies.py`, `backend/app/services/guest_tracking.py`, `backend/app/models/incident_claim.py`, `backend/app/models/guest_tracking_credential.py`, `frontend/lib/supabase-auth.ts`, `frontend/lib/session.ts` |
| Email/maps/config/dependencies | `backend/app/config.py`, `backend/app/services/email.py`, `backend/requirements.txt`, `frontend/lib/config.ts`, `frontend/components/control/Map.tsx`, `frontend/components/control/IncidentMap.tsx`, `frontend/components/control/OpenStreetMapMap.tsx`, `frontend/package.json`, `backend/.env.example`, `frontend/.env.example` |

### Official external references (accessed 29 Nov 2026)

1. Kerala State Planning Board, [Economic Review 2025 — Road Safety](https://spb.kerala.gov.in/economic-review/ER2025/111.php?pid=111): 2024 crash/death/injury counts, 2024 two-wheeler accidents, 2024 vehicle registration context, partial 2025 figures.
2. Kerala State Planning Board, [Economic Review 2025, Volume I PDF](https://spb.kerala.gov.in/sites/default/files/2026-01/ER%202025%20Volume1%20Eng%20final.pdf): district vehicle registration and road-safety tables.
3. Ministry of Home Affairs, [Emergency Response Support System (ERSS)](https://www.mha.gov.in/emergency-response-support-system-erss): official description of 112 intake and dispatch context.
4. Kerala Health Department, [KANIV-108 ambulance project](https://health.kerala.gov.in/ambulancedetails): official project description and district deployment information.
5. Wispr Flow Help Center, [Flow plans and features](https://docs.wisprflow.ai/articles/9559327591-flow-plans-and-what-s-included): current plan description, including dictation limits and listed price snapshot.
6. Wispr Flow, [Pricing page](https://wisprflow.ai/pricing): public plan and language-count claims; it does not establish AcciVoice integration or Malayalam accuracy.
7. Supabase, [Pricing](https://supabase.com/pricing): current plan, Auth and database usage limits/pricing snapshot.
8. Google for Developers, [Google Maps Platform India pricing](https://developers.google.com/maps/billing-and-pricing/pricing-india) and [India billing FAQ](https://developers.google.com/maps/billing-and-pricing/india): SKU-based India pricing and eligibility.
9. OpenStreetMap Foundation, [Tile Usage Policy](https://operations.osmfoundation.org/policies/tiles/): attribution, caching, usage restrictions and best-effort/no-SLA status.

## 17. Recommended 13-page pitch deck content

1. **Title and promise** — “AcciVoice Kerala: turn a witness report into a structured, trackable incident.” Label it a prototype; avoid “automated emergency dispatch.”
2. **Problem** — 2024 Kerala road-accident burden with 48,834 accidents, 3,880 deaths and 54,796 injuries. Cite SCRB via Kerala SPB. Add interview evidence only when gathered.
3. **Solution** — Show speak/type → review/correct → submit → role-based status. State explicitly that service actions are simulated today.
4. **User journey** — One witness narrative; human confirmation; required contacts; optional GPS; report ID and tracking view. Show what happens if location is unknown.
5. **Product demo and current status** — Screens from witness, police and hospital views. Label which parts use mock data and which require live Supabase/SMTP/provider setup.
6. **Technology and language truth** — Browser/manual transcription plus deterministic extraction; Malayalam/Manglish/English rule coverage is early and needs benchmark evidence. No LLM or TTS is integrated.
7. **Market opportunity** — Use statewide accident counts as need context. Present TAM/SAM/SOM formulas and list missing buyer counts and contract values; do not invent rupee totals.
8. **Buyer and business model hypotheses** — Compare government/institution license, hospital plan, ambulance operator plan and integration/support contracts. Mark all as unvalidated; identify budget owner questions.
9. **Go-to-market pilot** — Recommend shadow-mode Ernakulam/Kochi corridor as a technical candidate; specify partner authorizations, hospital and ambulance roles, manual fallback and safety gates.
10. **Competitive and complementary landscape** — ERSS-112, Kerala 108, police CAD, hospital HIS and ambulance dispatch systems. Position as a possible authorized intake/visibility complement, not a replacement.
11. **Dependencies and cost drivers** — Supabase plan/compute, optional Google Maps usage, OSM tile limits, optional Wispr user cost, unspecified SMTP and hosting. Show that no AI API cost exists currently because no hosted model is used.
12. **Safety, privacy and adoption risks** — Language/extraction errors, location mismatch, PII, guest-email dependency, false impression of dispatch, procurement/integration. Show mitigations and validation metrics.
13. **Roadmap and ask** — Ask for a pilot sponsor and workflow/data-access discovery with police/health, one hospital and ambulance representation. Roadmap: validate → shadow pilot → authorized integration → district expansion. Do not imply a partner is already committed.

## Information We Still Need From the Founding Team

- Which speech-to-text path is intended for the pitch: browser recognition, Wispr Flow, or a future contracted provider? Which exact Malayalam/Manglish combinations have been tested and by whom?
- Is the uncommitted Malayalam extractor change intended to be retained, and what is the accepted operational meaning of `HIGH` versus `CRITICAL`?
- Who is the intended buyer and budget owner: Kerala Police/ERSS, Health Department, hospitals, an ambulance operator, or an integrator?
- Is there an authorized pilot sponsor or any institutional contact/letter of intent? None appears in the repository.
- Which Kerala district/corridor should be piloted, and what approved district-level incident/facility dataset is available?
- Is AcciVoice intended to hand off to 112/108, replace an existing intake step, or operate only as an internal prototype? What interfaces and permissions exist?
- Which Supabase project, hosting vendors, SMTP provider, production region, backup/retention policy and target uptime are approved? No credentials or live service account were inspected.
- Are there privacy, security, clinical, public procurement or emergency-service requirements already agreed with an institution?
- What willingness-to-pay, pilot budget, contract length and support expectations have buyers expressed?
- Which performance evidence is available from actual user tests, outside the README's reported local checks: language accuracy, location error, submission completion, dispatch acknowledgement and workload impact?
