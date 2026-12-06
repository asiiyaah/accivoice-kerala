# Member 3 Implementation Progress

Branch: `main`

This checklist tracks the Member 3 work plan in `MEMBER_3_Hospital_Ambulance.md`. “Blocked” means implementation depends on a shared contract or foundation that is not present or confirmed. Blocked work is intentionally parked; no UI-only workaround should bypass the police verification gate.

## M3-01–M3-13 dependency reassessment

| M3 task | Previous blocker | New implementation found | Remaining dependency | Status | Next action |
|---|---|---|---|---|---|
| M3-01 Profile/capacity | Member 1 organization ownership; no capacity model | `frontend/components/hospital/profile/HospitalProfileCapacity.tsx` provides a reusable editor | Hospital-scoped self-service profile API, capacity storage/audit, organization authorization; capacity units/freshness agreement | PARTIALLY UNBLOCKED | Bind only after the scoped profile/capacity API is delivered. |
| M3-02 Verified inbox | Member 1 verification gate and offer event | M2 hides hospital identity from reporters until acceptance, not a hospital verification gate or offer API | Server-side verification filter, trusted organization offer, authorized details API and outbox | BLOCKED BY MEMBER 1 | Wait for Member 1's foundation; then verify list/detail isolation before wiring the UI. |
| M3-03 Response/dispatch | M3-02 plus Member 1 state/outbox contract | Legacy incident-level accept/decline/ambulance actions remain in `backend/app/routes/hospital.py` | Offer/dispatch records, agreed transitions, atomic audit/outbox; backend `AT_HOSPITAL` still means handover | BLOCKED BY MEMBER 1 | Migrate only against the delivered state/outbox contract. |
| M3-04 Fleet | No fleet model or ownership contract | `frontend/components/hospital/ambulances/AmbulanceFleet.tsx`; M2's `vehicle_details` is reporter-supplied crash-vehicle data, not fleet | Ambulance persistence/API, organization ownership, approved operational and availability enums | PARTIALLY UNBLOCKED | Bind the prepared UI after fleet schema/status API is agreed and available. |
| M3-05 Driver accounts | Member 1 shared auth/membership/role contract | No driver implementation in the pull | Driver identity, active organization membership, role, lifecycle and server authorization | BLOCKED BY MEMBER 1 | Wait for shared auth/membership foundation. |
| M3-06 Assignment/concurrency | M3-03/04/05 | No ambulance/assignment model/API or concurrency reservation added | Verified accepted offer, fleet records, driver authorization, atomic reservation and uniqueness/locking | BLOCKED BY MEMBER 1 | Implement reservation after offer, fleet and driver foundations land. |
| M3-07 Driver dashboard/trips | M3-05/06 | `frontend/components/hospital/driver/DriverTripWorkspace.tsx` accepts one trip and caller-supplied actions | Driver-scoped assignment API, authorized action list and approved trip transitions | PARTIALLY UNBLOCKED | Bind after driver auth and assignment endpoints exist. |
| M3-08 Tracking | M3-06/07 and Member 1 realtime authorization | `frontend/lib/locate.ts` adds explicit-call `watchLocation()` with timestamp/accuracy and cleanup | Active-assignment authorization, location transport/storage, realtime access and retention policy | PARTIALLY UNBLOCKED | Do not start/publish tracking until assigned-trip authorization and realtime contracts exist. |
| M3-09 Recommendations | M3-01/02/06 and geographic data | No capacity, offer or fleet suitability implementation added | Shared clinical/capacity/ranking policy plus Member 1 offer/geographic data | BLOCKED BY SHARED AGREEMENT | Agree suitability inputs and policy after upstream data foundations are implemented. |
| M3-10 Notifications/history | Member 1 outbox and persisted operational records | No outbox/event consumer or history model added; email calls remain direct | Durable outbox/event, retries/deduplication, scoped delivery and persisted records | BLOCKED BY MEMBER 1 | Integrate only with Member 1's implemented outbox. |
| M3-11 UI redesign | Operational API/roles/data were unavailable | Responsive shell in `frontend/app/hospital/(desk)/layout.tsx`, `page.tsx`, `frontend/components/hospital/HospitalWorkspaceNav.tsx` and `HospitalIntegrationNotice.tsx` | Verified inbox, role capabilities, capacity/fleet/driver APIs; dashboard data states | PARTIALLY UNBLOCKED | Keep real operational tabs unavailable until authorized data APIs exist. |
| M3-12 | Not listed in previous plan/checklist | No package or implementation found in `MEMBER_3_Hospital_Ambulance.md` or the two contract/progress docs | Team must define scope, owner and dependencies | BLOCKED BY SHARED AGREEMENT | Add an agreed package definition before scheduling work. |
| M3-13 | Not listed in previous plan/checklist | No package or implementation found in `MEMBER_3_Hospital_Ambulance.md` or the two contract/progress docs | Team must define scope, owner and dependencies | BLOCKED BY SHARED AGREEMENT | Add an agreed package definition before scheduling work. |

M3-00 baseline documentation remains in progress because the reporter/hospital projection proposal is not approved. No M3-01–M3-13 package is fully UNBLOCKED or ALREADY COMPLETED. M3-01/04/07/08/11 have only the independent presentation/browser portions noted above. The reporter hospital-identity compatibility issue is resolved at the API projection level; that is not completion of an entire M3 package.

## Member 2 pull reassessment — implementation evidence

Repository snapshot before this documentation-only commit: branch `main`, `HEAD` and `origin/main` both at `1a293c6` (`docs(reporter): document contracts and extraction evaluation`). The pull introduced `d19141e` and `1a293c6`; these are already included in the then-current `origin/main`. Other Member 2-authored reporter changes now present in history are:

| Commit | Files changed | Actual result |
|---|---|---|
| `3886d7e` `fix(reporter): hide unaccepted hospital assignment` | `backend/app/routes/incidents.py` | Omits reporter hospital summary until `hospital_status == ACCEPTED`. |
| `bd54507` `fix(reporter): gate guest hospital name on acceptance` | `backend/app/services/guest_tracking.py` | Returns `assigned_hospital_name` only after acceptance. |
| `f3599fd` `test(reporter): expect hospital details after acceptance` | `backend/tests/test_hospital_admin.py`; `backend/tests/test_police_verification.py` | Updates assertions for the acceptance gate. |
| `9a3ad11` `fix(reporter): clarify voice input methods` | `frontend/lib/i18n.tsx` | Copy changes only. |
| `d19141e` `feat(reporter): capture structured vehicle details` | `backend/app/models/incident.py`; `backend/app/routes/incidents.py`; `backend/app/schemas/incident.py`; `backend/migrations/versions/0006_incident_vehicle_details.py`; `frontend/app/(citizen)/report/details/page.tsx`; `frontend/lib/api.ts`; `frontend/lib/i18n.tsx`; `frontend/lib/mock.ts`; `frontend/lib/report-store.tsx`; `frontend/types/incident.ts` | Adds optional reporter vehicle type/plate/description capture and JSON persistence. `PoliceIncidentOut` includes these details; ordinary `IncidentOut` (used by hospital routes) omits them. This is not ambulance fleet data. |
| `1a293c6` `docs(reporter): document contracts and extraction evaluation` | `backend/data/evaluation/reporter_extraction_v1.jsonl`; `backend/scripts/__init__.py`; `backend/scripts/evaluate_reporter_extraction.py`; `backend/tests/test_reporter_extraction_eval.py`; `docs/implementation/member-2-reporter-ai-contract.md`; `frontend/components/VoiceButton.tsx` | Adds reporter/AI proposal and extraction evaluation assets; it does not implement hospital projection, evidence access or outbox delivery. |

### Verified behavior and remaining gaps

- Reporter progress routes are `POST /api/incidents`, `GET /api/me/incidents`, `GET /api/me/incidents/{incident_id}` and guest `GET /api/incidents/{incident_id}/guest-tracking`. `reporter_progress()` in `backend/app/routes/incidents.py` and `get_guest_tracking_response()` in `backend/app/services/guest_tracking.py` gate the hospital summary/name on `ACCEPTED`. This resolves premature reporter hospital identity exposure in those projections.
- Reporter status fields are typed, but authenticated progress still copies every `IncidentEvent.event` into `ReporterTimelineEvent.event`. Guest tracking has a public event map, but it explicitly tells the reporter that a hospital declined or the incident was reassigned. No team-approved generic progress projection replaces those event details yet.
- `backend/app/schemas/incident.py` defines `VehicleDetail` and `PoliceIncidentOut`; migration `0006_incident_vehicle_details.py` persists `Incident.vehicle_details`. `backend/app/routes/hospital.py` uses `IncidentOut`, which omits `vehicle_details`. Hospitals currently receive only the legacy `vehicles` type list plus transcript, location, statuses and full timeline messages; this is not a verified-only or care-coordination-only projection.
- `IncidentOut` omits `witness` contact by default and there is no reporter identity-document/evidence model or upload/access route in the application. The hospital response does include `transcript`, so sensitive free-text can still be exposed through ordinary hospital incident access. Scene evidence access is not implemented.
- The hospital API remains `GET /api/hospital/incidents` and `GET /api/hospital/incidents/{incident_id}`, scoped by integer `hospital_id` only. It does not filter `verification_status`; incident creation still preassigns and emails injury reports while verification is pending. No `organization_id`, offer model, durable outbox model/event or outbox worker exists in the backend.
- Emails are called directly through `notify_hospital()` in `backend/app/routes/incidents.py` and from reassignment in `backend/app/routes/hospital.py`; reporter confirmation is also sent directly from incident creation. No transactional outbox or reporter progress notification integration was added.
- The target trip contract says `AT_HOSPITAL` means arrival at the receiving hospital. Current backend literal/comment, `POST /api/hospital/incidents/{incident_id}/ambulance/{action}`, `AMBULANCE_AT_HOSPITAL` guest text, frontend status labels and mock progression still define it as patient handover. M2's document records the target proposal, but behavior is not yet compatible.

## Compatibility with current Member 3 code

| Member 3 implementation | Compatibility finding |
|---|---|
| `frontend/app/hospital/(desk)/page.tsx`, `layout.tsx`, `incidents/[id]/page.tsx`, `frontend/components/hospital/HospitalWorkspaceNav.tsx`, `HospitalIntegrationNotice.tsx` | M2's reporter vehicle schema does not conflict. The overview/detail pages do not fetch or display incident data pending Member 1's safe API. Existing hospital APIs remain unsafe server-side. |
| `frontend/components/hospital/profile/HospitalProfileCapacity.tsx` | Uses the existing Admin `Hospital` type and generic save callbacks; M2 did not change that type. No hospital self-service endpoint or capacity persistence exists. |
| `frontend/components/hospital/ambulances/AmbulanceFleet.tsx` | Its fleet fields are distinct from incident `vehicle_details`; no API/status mapping exists, by design. |
| `frontend/components/hospital/driver/DriverTripWorkspace.tsx` | Generic status/actions do not consume reporter vehicle details. It is not wired to driver APIs. Its receiving-hospital-arrival wording conflicts with current backend handover semantics until the backend contract is migrated. |
| `frontend/lib/locate.ts` | M2's `report-store.tsx` uses the existing `isFresh()` helper; the added explicit `watchLocation()` helper is additive and unused by reporter capture. No coordinate upload/authorization integration exists. |

## Current implementation slice

- Hospital dashboard foundation: **complete**. The responsive workspace shell, reusable integration notice and truthful pending state are in place. The overview and direct incident detail page do not fetch or render the current unverified incident feed. The API itself remains unsafe until Member 1 delivers the server-side gate; this UI work does not fix backend access.
- Profile/capacity, fleet, driver and tracking interfaces: only reusable shells/components may proceed until the relevant persisted models and authorization contracts exist. Do not add fake operational data.
- Dashboard data states: role/access loading is handled by the existing shared role gate. Offer loading, error, empty and success states remain blocked until a safe verified-offer API exists; do not simulate these states with fabricated records.
- Location foundation: an explicit-call browser watch helper returns timestamped coordinates and accuracy, with cleanup and permission/error reporting. It does not collect automatically, persist, publish or claim that live tracking is active.
- Fleet/driver presentation: reusable fleet form/card and single-assignment driver trip view are prepared. They do not fetch data, define ownership, seed examples, or supply canonical status options; callers must bind approved API results/actions.
- Profile/capacity presentation: a reusable editor uses the existing hospital profile fields and separate manually reported emergency/ICU counts. No hospital self-service profile endpoint or capacity persistence exists here. Integration requires Member 1's server-scoped organization/profile API, capacity write/read contract, and updated-at/updated-by audit fields.

## Member 1 agreed target — foundation implementation pending

The ownership and verified-offer direction is agreed; Member 1 is implementing the shared foundation. Full target is in the [contract draft](member-3-hospital-ambulance-contract.md#member-1-verification-and-hospital-offer). No shared organization, membership, verified offer or durable outbox implementation is present in this checkout yet.

- `organization_id` is proposed as tenant/ownership key; a hospital profile belongs to one organization and district, while existing `hospital_id` remains the profile ID during migration. Offers name a trusted server-selected recipient organization; hospital access is limited to that organization's offered/assigned cases.
- Offers occur only after authorized police verification commits. Verification/assignment and a minimal `HospitalIncidentOffered`-style durable outbox event are proposed in one transaction. Retry/deduplication uses `event_id`, with one offer per incident, recipient and offer version. Unverified, under-review, rejected or information-requested incidents produce no offer.
- Interim routing decision: nearest active, located hospital; recipients remain server-selected.
- Proposed roles are `HOSPITAL_ADMIN`, `HOSPITAL_DISPATCH` and `AMBULANCE_DRIVER`. Drivers need active organization membership and explicit trip assignment; existing `HOSPITAL` accounts need migration mapping and backend authorization.
- Proposed hospital response is `PENDING` → `NOTIFIED` → `ACCEPTED`/`DECLINED`, with `WITHDRAWN` not undoing police verification. Trip transitions are `NOT_REQUIRED` → `REQUESTED` → `DISPATCHED` → `EN_ROUTE` → `ARRIVED` → `TRANSPORTING` → `AT_HOSPITAL`; accepted transitions atomically update state, audit/timeline and outbox.
- Trip meaning decision: `ARRIVED` is arrival at the accident scene; `AT_HOSPITAL` is arrival at the receiving hospital. Model patient handover separately if it is later needed.

## Member 2 proposal received — pending team approval

Received 2026-12-05; still pending team approval. See the [contract draft](member-3-hospital-ambulance-contract.md#member-2-reporter-progress-and-hospital-visible-data-proposal). Do not change reporter APIs/schema/events based on this proposal until approved.

- Reporter progress is allowlisted: verification `PENDING` / `VERIFIED` / `REJECTED`; incident `REPORTED` / `CONFIRMED` / `RESPONDING` / `RESOLVED`; only safe police, hospital and ambulance progress.
- `ARRIVED` means at the accident scene; the team has selected `AT_HOSPITAL` as arrival at the receiving hospital.
- Hospital identity is visible to reporters only after acceptance. Decline/reassignment details are replaced with generic progress text.
- Reporter notifications come from Member 1's transactional outbox; Member 3 does not publish directly to reporters.
- Hospital data after verification is limited to care coordination. Identity documents are never exposed through ordinary hospital access; contact details stay hidden pending explicit agreement on necessity and controls.
- Reporter hospital-identity compatibility issue: resolved in the current code by M2's acceptance checks in `reporter_progress()` and guest tracking. The separate Member 1 server-side hospital verification gate is still missing. Reporter timeline events remain broader than the proposed generic decline/reassignment view.

## Completed work

- Inspected the current hospital routes, models, schemas, role dependencies, dashboard, incident detail UI and hospital service.
- Recorded current APIs, reusable pieces, missing data models, proposed interfaces and Member 1/2 questions in [the contract draft](member-3-hospital-ambulance-contract.md).
- Added the responsive hospital workspace navigation and a data-free overview integration state; incident details/actions remain unavailable until the verified-only API is ready.
- Added a browser location-watch helper for later assigned-trip integration; it sends no coordinates and starts only when explicitly called.
- Added reusable fleet and single-assignment driver UI components ready to bind to the agreed API, without mock data or frontend authorization assumptions.
- Added a reusable profile/capacity editor with coordinate/count validation and explicit manual-capacity freshness metadata; no API or ownership schema was added.
- Commit `78bd0e5` — `docs(hospital): document operational contracts` (contract draft only).

## Safe next step

Continue independent dashboard and reusable UI work without fake data or unverified incident reads. Keep M3-02, M3-03, M3-05/06, and M3-10 blocked until Member 1 pushes the organization/membership, verified-only offer and durable outbox foundations. Keep reporter-progress API changes pending Member 2 approval. Integrate the hospital inbox only after verifying server-side organization isolation.

## Validation and repository state

- Documentation-only reassessment; no tests were run.
- `git diff --check` passed before commit.
- Frontend TypeScript check passed: `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json`.
- The pre-existing modified `README.md` and untracked `MEMBER_3_Hospital_Ambulance.md` are preserved and must remain unstaged unless their owner requests otherwise.
