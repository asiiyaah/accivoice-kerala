# Member 3 Implementation Progress

Branch: `hospital-ambulance-operations`

This checklist tracks the Member 3 work plan in `MEMBER_3_Hospital_Ambulance.md`. “Blocked” means implementation depends on a shared contract or foundation that is not present or confirmed. Blocked work is intentionally parked; no UI-only workaround should bypass the police verification gate.

## Status

| Package | Status | Completion / dependency |
|---|---|---|
| M3-00 Baseline and shared contracts | Baseline documented; Member 2 proposal received, pending team approval; Member 1 contracts outstanding | Repository inventory and draft interface committed. Member 1 must confirm organization/hospital ownership, verified-offer event, permissions and shared lifecycle/outbox. Member 2's reporter-progress/hospital-data proposal is recorded but not approved. |
| M3-01 Hospital profile and capacity | Blocked | Depends on Member 1 organization/hospital ownership model. |
| M3-02 Verified incident inbox | Blocked | Depends on Member 1's server-side verified-only gate and offer/event contract. Current APIs and email flow expose pre-verification injury reports; do not mask this only in the UI. |
| M3-03 Hospital response and dispatch lifecycle | Blocked | Depends on M3-02 and Member 1's authoritative state machine/outbox contract. |
| M3-04 Ambulance fleet management | Blocked | Depends on the agreed hospital organization/ownership contract. |
| M3-05 Driver accounts and management | Blocked | Depends on Member 1 shared authentication, membership and driver-role contract. |
| M3-06 Ambulance assignment and concurrency safety | Blocked | Depends on M3-03, M3-04 and M3-05. |
| M3-07 Driver dashboard and trip updates | Blocked | Depends on M3-05 and M3-06. |
| M3-08 Realtime location and tracking | Blocked | Depends on assignments, driver workflow and Member 1's realtime authorization/infrastructure contract. |
| M3-09 Hospital recommendations | Blocked | Depends on capacity, verified offers, fleet availability and geographic data. |
| M3-10 Hospital notifications and operational history | Blocked | Depends on Member 1's transactional outbox/notification contract and persisted offer/dispatch records. |
| M3-11 Hospital UI redesign | Blocked | A feature-complete redesign depends on the verified inbox, role capabilities, capacity, fleet, drivers, dispatch and history APIs. Building placeholder tabs now would imply unavailable operations are real. |

## Member 2 proposal received — pending team approval

Received 2026-12-05; see the [contract draft](member-3-hospital-ambulance-contract.md#member-2-reporter-progress-and-hospital-visible-data-proposal) for full detail. This proposal does not authorize production API, schema or event changes.

- Reporter progress is allowlisted: verification `PENDING` / `VERIFIED` / `REJECTED`; incident `REPORTED` / `CONFIRMED` / `RESPONDING` / `RESOLVED`; only safe police, hospital and ambulance progress.
- `ARRIVED` means at the accident scene; `AT_HOSPITAL` means patient handover.
- Hospital identity is visible to reporters only after acceptance. Decline/reassignment details are replaced with generic progress text.
- Reporter notifications come from Member 1's transactional outbox; Member 3 does not publish directly to reporters.
- Hospital data after verification is limited to care coordination. Identity documents are never exposed through ordinary hospital access; contact details stay hidden pending explicit agreement on necessity and controls.
- Compatibility issue recorded: `ReporterIncidentProgress` currently includes a hospital summary before acceptance, and guest tracking currently exposes `assigned_hospital_name`. Correct after team approval, while preserving Member 1's server-side verification gate.

## Completed work

- Inspected the current hospital routes, models, schemas, role dependencies, dashboard, incident detail UI and hospital service.
- Recorded current APIs, reusable pieces, missing data models, proposed interfaces and Member 1/2 questions in [the contract draft](member-3-hospital-ambulance-contract.md).
- Commit `78bd0e5` — `docs(hospital): document operational contracts` (contract draft only).

## Safe next step

Resume implementation after Member 1 confirms the organization/ownership, role, verification, offer and outbox contracts, and the team approves Member 2's proposal. M3-01 can proceed once hospital ownership is confirmed. M3-02 requires Member 1's server-side gate and offer API/event; then verify API-level hospital isolation before changing the inbox UI. Correct the reporter hospital-identity compatibility issue only against the approved allowlist and acceptance rule.

## Validation and repository state

- No tests were run for the documentation-only work.
- `git diff --cached --check` passed for the contract draft before its commit.
- At the time this tracker was created, `README.md` was modified and `MEMBER_3_Hospital_Ambulance.md` was untracked in the working tree. They are pre-existing team/user files and must remain unstaged unless their owner requests otherwise.
