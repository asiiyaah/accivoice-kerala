# Member 3 Implementation Progress

Branch: `main`

This checklist tracks the Member 3 work plan in `MEMBER_3_Hospital_Ambulance.md`. “Blocked” means implementation depends on a shared contract or foundation that is not present or confirmed. Blocked work is intentionally parked; no UI-only workaround should bypass the police verification gate.

## Status

| Package | Status | Completion / dependency |
|---|---|---|
| M3-00 Baseline and shared contracts | In progress | Repo baseline recorded. Member 1's ownership/verified-offer direction is agreed, but implementation is pending. Member 2's reporter visibility proposal is received and still pending team approval. |
| M3-01 Hospital profile and capacity | Partially independent | Profile/capacity editor UI is prepared. Existing hospital details are managed through Admin APIs; hospital self-service read/update, capacity persistence/audit and organization scoping await Member 1's model/API. |
| M3-02 Verified incident inbox | Blocked until Member 1 | Requires server-side verification gate, authorized offer API/event and organization isolation. Existing hospital API still includes pre-verification reports. |
| M3-03 Hospital response and dispatch lifecycle | Requires shared integration | Depends on M3-02 and Member 1's authoritative state machine and outbox. |
| M3-04 Ambulance fleet management | Partially independent | Reusable registration/type/status/availability form and unit card are prepared. Persistence, canonical status options and ownership require the shared API/model. |
| M3-05 Driver accounts and management | Blocked until Member 1 | Requires shared authentication, organization membership and backend driver authorization. |
| M3-06 Ambulance assignment and concurrency safety | Requires shared integration | Depends on accepted offers, fleet, driver membership and transactional reservation safeguards. |
| M3-07 Driver dashboard and trip updates | Partially independent | Mobile-first single-trip view is prepared. Authorized assignment loading and allowed actions depend on M3-05/06 and Member 1's role contract. |
| M3-08 Realtime location and tracking | Partially independent | Opt-in browser location watch is prepared. Starting it from a driver screen, publishing samples, and displaying live tracking require active assignments, authorization and realtime infrastructure. |
| M3-09 Hospital recommendations | Requires shared integration | Depends on verified offers, capacity, fleet availability and agreed geographic/clinical policy. |
| M3-10 Hospital notifications and operational history | Blocked until Member 1 | Requires transactional outbox/notification integration and persisted operational records. |
| M3-11 Hospital UI redesign | Partially independent | Dashboard shell and navigation can proceed. Data-backed loading/error/empty/success states and operational views wait for real authorized APIs; show integration-pending honestly in the meantime. |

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
- Compatibility issue recorded: `ReporterIncidentProgress` currently includes a hospital summary before acceptance, and guest tracking currently exposes `assigned_hospital_name`. Correct after team approval, while preserving Member 1's server-side verification gate.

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

- Frontend TypeScript check passed: `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json`.
- `git diff --check` passed. No frontend test script or test framework is configured, so no focused UI tests were run.
- The pre-existing modified `README.md` and untracked `MEMBER_3_Hospital_Ambulance.md` are preserved and must remain unstaged unless their owner requests otherwise.
