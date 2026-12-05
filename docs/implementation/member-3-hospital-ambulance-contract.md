# Member 3 Hospital and Ambulance Contracts (Draft)

**Status:** Draft for Member 1 / Member 2 review. This document records the repository baseline and proposes integration boundaries; it is not an agreed API or event schema. Do not implement consumers that expose hospital data before the verification gate is confirmed.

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
3. Member 1's transactional outbox/event mechanism publishes an idempotent verified-incident or authorized hospital-offer event. Exact event name, payload, destination selection and retry contract are **TBD by agreement**.
4. The hospital API reads only offers explicitly addressed to the authenticated user's hospital. Pending and rejected incidents must return no record and trigger no notification, cache entry or subscription.
5. Member 3 consumes the agreed offer/API; it does not infer hospital eligibility from `verification_status` in the browser or create a parallel verification mechanism.

### Hospital response and dispatch concepts

Keep these records separate from the incident's police verification state:

- Hospital response proposal: `WAITING`, `ACCEPTED`, `DECLINED`, `CLOSED`; decline requires a nonblank reason.
- Dispatch proposal: `NOT_ASSIGNED`, `AMBULANCE_ASSIGNED`, `DISPATCHED`, `ARRIVED`, `HANDOVER_COMPLETED`, `CANCELLED`.
- Trip/vehicle availability is a distinct lifecycle. Handover alone does not mark a unit available if return-to-base is required.

The existing `NOTIFIED` / `ACCEPTED` / `DECLINED` incident fields are legacy integration data. Migration and transition mapping require Member 1 agreement; do not silently replace or reinterpret those values in a Member 3-only change.

### Hospital roles and drivers

- Hospital Admin manages their hospital profile, capacity, staff, fleet and drivers.
- Dispatch Staff performs only explicitly granted offer/dispatch actions.
- A driver identity is created through shared authentication and linked to one hospital; no public driver registration.
- Candidate role name, membership representation, capability claims and activation flow are **TBD by Member 1**.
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

## Member 2 reporter contract questions

- Which incident status and hospital/dispatch progress fields are safe for reporter tracking?
- Should a reporter see the assigned hospital before acceptance, and when should hospital identity be exposed?
- Which notification event and payload are used for requests for more information and hospital/ambulance progress?
- What reporter evidence fields may be shown to hospital staff, and which remain police-only?

No reporter, transcript, phone, identity document or evidence content should be copied into a driver response or notification unless explicitly required and authorized.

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

- Member 1: organization/hospital identifier; verified event/outbox contract; hospital offer authorization; shared transition service; driver role/membership; permission capabilities; notification and WebSocket authorization.
- Member 2: reporter progress contract, notification representation and evidence visibility.
- Product/operations: capacity units and freshness threshold; required capabilities; decline reason policy; trip completion versus return-to-base availability; location sampling and retention policy.
