# Member 3 Hospital and Ambulance Contracts (Draft)

**Status:** Draft; Member 1's hospital/ambulance proposal (2026-12-06) and Member 2's reporter-progress/hospital-visible-data proposal (2026-12-05) are received and pending team approval. Nothing in this document is a finalized API, database or event contract. Do not implement consumers that expose hospital data before the verification gate is confirmed.

## Baseline inspected

- `backend/app/models/hospital.py`: hospital identity, contact, address, coordinates, active flag, district code and timestamps. No capacity, service capability, ambulance fleet or driver data.
- `backend/app/models/incident.py`: one `hospital_id`; verification and hospital/ambulance status strings live on the incident. `IncidentEvent` is the only response history. No offer, dispatch, assignment, trip or location record.
- `backend/app/routes/hospital.py`: hospital users list/read incidents constrained by `hospital_id`; accept/decline and ambulance status endpoints. List/detail do not require police verification. Ambulance changes update incident status, not a unit assignment.
- `backend/app/routes/admin.py`: state/district admin hospital CRUD and creation/list/update for hospital users. Hospital staff currently share the `HOSPITAL` role.
- `backend/app/routes/dependencies.py`: `require_hospital` checks active hospital membership. No dispatch capability or driver dependency exists.
- `frontend/app/hospital/(desk)/page.tsx` and `incidents/[id]/page.tsx`: dashboard, incident detail, accept/decline and simulated ambulance progression. The UI currently displays a pre-alert banner for pending verification; that must be removed only when Member 1's server-side gate is available.
- `frontend/lib/api.ts` and `frontend/lib/mock.ts`: live API adapter and browser simulation; the mock is not an operational source of fleet or trip truth.
- `backend/app/services/hospital_service.py`: nearest active hospital by straight-line Haversine distance; no capacity or travel-time suitability.

## Existing API surface

Current routes (all unversioned):

- `GET /api/hospital/incidents`
- `GET /api/hospital/incidents/{incident_id}`
- `POST /api/hospital/incidents/{incident_id}/accept`
- `POST /api/hospital/incidents/{incident_id}/decline` with optional `message`
- `POST /api/hospital/incidents/{incident_id}/ambulance/{action}` where action is request, dispatch, en-route, arrived, transporting or at-hospital
- Admin hospital CRUD and staff provisioning under `/api/admin/hospitals...`

The existing hospital scope is worth retaining. Its incident inbox is not safe for the target yet: creation can assign and email an injury report while `verification_status=PENDING`, and hospital list/detail do not filter verification status. The plan assigns the authoritative gate to Member 1; Member 3 must not implement a frontend-only filter.

## Proposed shared boundaries (pending agreement)

### Member 1: verification and hospital offer

1. Member 1 remains authoritative for police verification and the incident state machine.
2. A hospital offer becomes available only after a committed successful verification.
3. Member 1 proposes a durable outbox event (example: `HospitalIncidentOffered`) written in the same database transaction as successful authorized verification and hospital assignment. Proposed minimal payload: `event_id`, `schema_version`, `incident_id`, `district_id`, recipient `organization_id`, optional `hospital_id`, `occurred_at` and correlation ID. Hospital details are fetched through an authorized API.
4. `organization_id` is proposed as the tenant/ownership key. Each hospital profile belongs to exactly one organization and one district; existing integer `hospital_id` remains the hospital-profile ID during migration. An offer names the recipient organization and may include its hospital profile ID. Server-side trusted routing selects the recipient; clients cannot establish access by supplying an ID. Hospital users access only incidents offered or assigned to their organization.
5. A hospital offer is created only after an authorized verification commits successfully. Pending, under-review, rejected and information-requested incidents produce no offer. The proposal requires outbox retry, consumer deduplication by `event_id`, and one offer per incident/recipient/offer version so retries do not duplicate offers.
6. The proposed first routing rule is a server-selected eligible hospital. Whether the prototype's nearest active, located hospital remains the interim rule or district/jurisdiction eligibility replaces it is unresolved and requires team confirmation.
7. The hospital API reads only offers explicitly addressed to the authenticated user's organization. Unverified incidents must return no record and trigger no notification, cache entry or subscription.
8. Member 3 consumes the agreed offer/API; it does not infer hospital eligibility from `verification_status` in the browser or create a parallel verification mechanism.

### Hospital response and dispatch concepts

Keep these records separate from the incident's police verification state. Member 1 proposes the following target lifecycle; pending team approval:

- Hospital response: `PENDING` → `NOTIFIED` → `ACCEPTED` or `DECLINED`. A decline may trigger an offer to the next eligible hospital. `WITHDRAWN` withdraws an offer and does not undo police verification.
- Ambulance trip: `NOT_REQUIRED` → `REQUESTED` → `DISPATCHED` → `EN_ROUTE` → `ARRIVED` → `TRANSPORTING` → `AT_HOSPITAL`.
- In Member 1's proposal, `ARRIVED` means arrival at the accident scene and `AT_HOSPITAL` means arrival at the receiving hospital. Member 2's pending proposal defines `AT_HOSPITAL` as patient handover. This semantic conflict is unresolved; the team must reconcile it before any status/event implementation, potentially by representing hospital arrival and handover separately.
- Trip/vehicle availability is a distinct lifecycle. Handover alone does not mark a unit available if return-to-base is required.

Member 1 proposes that only dispatch staff in the assigned organization and the assigned driver make their permitted transitions. Each accepted transition updates authoritative database state, timeline/audit record and outbox event atomically. Invalid or duplicate transitions are rejected or handled idempotently; retries produce no duplicate downstream effects.

The existing `NOTIFIED` / `ACCEPTED` / `DECLINED` incident fields are legacy integration data. Migration and transition mapping require Member 1 agreement; do not silently replace or reinterpret those values in a Member 3-only change.

### Hospital roles and drivers (Member 1 proposal; pending team approval)

- `HOSPITAL_ADMIN` manages hospital staff and profile.
- `HOSPITAL_DISPATCH` views that hospital's offered cases, accepts or declines, and manages ambulance requests/dispatch.
- `AMBULANCE_DRIVER` sees only their own assigned trips and reports trip progress.
- A driver must have an active organization membership and explicit ambulance/trip assignment. Until a separate ambulance-operator organization model exists, the proposal scopes the driver to the hospital organization.
- Existing `HOSPITAL` accounts are mapped during migration. Security must be enforced by backend authorization, not frontend checks. Exact capabilities and migration mapping still require agreement.
- Driver reads and updates are scoped by authenticated driver identity and active assignment; responses contain only minimum operational incident details.

### Candidate API shapes (not approved routes)

Route names and schema versions must be agreed before implementation.

| Capability | Candidate request | Candidate response / invariants |
|---|---|---|
| Hospital profile/capacity | `PATCH` hospital profile with contact, coordinates, capabilities, emergency and ICU capacity | hospital-scoped profile plus `capacity_updated_at` and `capacity_updated_by`; clearly mark manually reported values and freshness |
| Verified inbox | `GET` offers for the authenticated hospital, paginated | offer ID, incident-safe summary, offer state, verification reference/time; source is the authorized offer table/event, never global incidents |
| Offer decision | `POST` offer accept or decline with a required decline reason | response record with actor and timestamp; does not modify police verification |
| Fleet | hospital-scoped ambulance create/update/deactivate | unit ID, registration, type, capabilities, active/availability state, latest location timestamp |
| Driver administration | hospital-scoped invite/activate/deactivate and permitted profile edits | driver profile with hospital membership; credentials handled only through shared auth |
| Assignment | request an ambulance/driver for an accepted authorized offer | assignment ID and reserved unit/driver; one transaction, row lock or equivalent plus uniqueness protection for active assignments |
| Driver trip | accept assignment and post ordered trip events | assignment and trip state; driver can act only on their own assignment; event actor/time retained |
| Location | submit coordinates, accuracy and capture time during active assignment | latest sample and freshness; only authorized hospital/police/report participants can read; stale data explicitly labeled |

## Member 2 reporter-progress and hospital-visible-data proposal

**Received 2026-12-05 — PENDING TEAM APPROVAL.** These are recorded proposals, not finalized contracts or authorization to change production APIs.

1. Reporter progress uses an allowlisted view. Proposed verification values: `PENDING`, `VERIFIED`, `REJECTED`; proposed incident values: `REPORTED`, `CONFIRMED`, `RESPONDING`, `RESOLVED`; include only safe police, hospital and ambulance progress.
2. `ARRIVED` means the ambulance reached the accident scene.
3. `AT_HOSPITAL` means patient handover at the hospital. This conflicts with Member 1's received proposal that it means arrival at the receiving hospital; resolve the shared meaning before implementation.
4. Show hospital identity to reporters only after hospital acceptance.
5. If a hospital rejects an offer and it is reassigned, reporter progress uses a generic message; do not expose the internal rejection or reassignment reason.
6. Reporter notifications are driven by Member 1's transactional outbox.
7. Member 3 must not publish notifications directly to reporters.
8. After police verification, hospital incident responses contain only care-coordination fields.
9. Reporter identity documents are never exposed through ordinary hospital incident access.
10. Reporter contact details remain hidden until the team explicitly agrees on operational necessity and access controls.

### Compatibility issue: hospital identity is currently exposed

The existing reporter response does not match proposal item 4 and requires correction after the team approves the contract:

- `ReporterHospitalSummary` includes hospital ID, name, address, coordinates and distance in `ReporterIncidentProgress` ([backend/app/schemas/incident.py](../../backend/app/schemas/incident.py)); `reporter_progress()` populates it whenever an incident already has an assigned hospital ([backend/app/routes/incidents.py](../../backend/app/routes/incidents.py)).
- Guest tracking returns `assigned_hospital_name` whenever the incident has a hospital ([backend/app/services/guest_tracking.py](../../backend/app/services/guest_tracking.py)).
- Injury reports are currently assigned during creation, before police verification, so these reporter views can expose hospital identity before acceptance and even before verification.

Correction must use the agreed reporter allowlist and reveal hospital identity only when the offer is accepted. Keep this compatibility issue separate from the Member 1 hospital verification gate: neither frontend filtering nor a Member 3-only alternate verification check is acceptable.

No reporter transcript, phone, identity document or evidence content should be copied into a driver response or notification unless the team explicitly authorizes the field and access policy.

## Dependencies and implementation order

1. **M3-00 (this draft):** record baseline; agree verification event, offer model, hospital capabilities, driver role, status contracts and reporter visibility with Members 1 and 2.
2. **M3-01 capacity/profile:** blocked on Member 1 organization/hospital ownership contract; then add scoped fields/history, admin APIs and UI.
3. **M3-02 verified inbox:** blocked on Member 1 gate and offer/event contract; implement API-level filter/isolation and idempotent consumption before UI changes.
4. **M3-03 response/dispatch records:** align with Member 1 state machine and outbox.
5. **M3-04/05 fleet and drivers:** align fleet ownership and shared identity capabilities.
6. **M3-06/07 assignment and driver trip:** depends on fleet, driver role, accepted verified offer and concurrency-safe reservations.
7. **M3-08 tracking and M3-09 recommendations:** depend on assignment, location/privacy policy, capacity freshness and geographic contracts.
8. **M3-10/11 notifications/history and UI organization:** depend on outbox/notification contract and operational records.

## Open decisions required before implementation beyond M3-00

- Member 1's proposals are received (2026-12-06), pending team approval: organization/hospital ownership and migration mapping; verified-only offer and durable outbox payload/retry/deduplication; trusted routing; role/membership permissions; transition authority and atomic audit/outbox behavior. Confirm nearest-active-hospital versus district/jurisdiction eligibility.
- Team: reconcile `AT_HOSPITAL` (receiving-hospital arrival vs patient handover) and confirm whether handover needs a distinct state/event.
- Member 2: reporter-progress and hospital-visible-data proposal received; pending team approval. Confirm the allowlisted fields/status meanings, post-acceptance hospital identity rule, generic decline/reassignment wording, outbox ownership and care-coordination field list.
- Product/operations: capacity units and freshness threshold; required capabilities; decline reason policy; trip completion versus return-to-base availability; location sampling and retention policy.
