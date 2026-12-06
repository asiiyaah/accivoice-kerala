# Member 2 Reporter and AI Contract

**Status: proposal / implementation inventory.** Shared status, hospital projection, evidence, notification, and information-request contracts remain pending team approval. This document records the current reporter implementation and the Member 2 proposal; it does not approve new shared routes or event schemas.

## Reporter journey and current API

1. Reporter enters a description by typing, optional browser speech recognition, or external Wispr Flow dictation into the focused text field.
2. `POST /api/analyze` accepts text and returns deterministic extraction for location, vehicle types, injury, blockage, language label, missing fields, uncertainty, and priority. It does not save an incident or receive audio.
3. Reporter reviews the extraction and can correct supported fields before proceeding.
4. Reporter can share a fresh device GPS location; if unavailable, a recognized place can supply a rough coordinate. GPS source and accuracy are persisted. A manually movable map pin is not implemented.
5. Reporter adds contact details and submits to `POST /api/incidents`. Signed-in reporters can list their own reports through `GET /api/me/incidents`; guests receive a scoped tracking link. Claim and guest tokens are stored hashed server-side.

Authentication uses the existing shared Supabase identity. Reporter routes and server-side ownership checks use the existing reporter role; this module does not create a separate password system.

## Current analysis schema

`POST /api/analyze` returns the original transcript plus `location`, `vehicles: string[]`, `injury_reported`, `road_blocked`, `priority`, a best-effort `language` label, `missing_fields`, and `uncertain_fields`. Corrections use the same supported structured fields. The extractor is transparent deterministic rules, not an LLM or validated Malayalam model. It cannot verify or dispatch an incident.

The reporter response schemas are `ReporterIncidentProgress` and `GuestIncidentTracking`. They are allowlisted progress views and omit transcript, contact fields, identity documents, and scene evidence. Hospital identity is returned only after acceptance in the current Member 2 branch; that local change does not establish Member 1's server-side hospital verification gate.

## Vehicle fields

The legacy `vehicles: string[]` remains supported. Member 2's additive implementation accepts optional `vehicle_details[]` entries containing `vehicle_type`, `registration_plate`, and `description`. Registration plates are optional. Structured details are included on police incident responses and omitted from reporter progress and hospital responses.

This additive schema and its migration require review by the shared API owner before merge. Plate photographs and explicit unavailable/damaged/unreadable states are not implemented because the evidence and canonical vehicle contracts are not yet available.

## Voice and transcription boundary

- Browser Web Speech is an optional best-effort browser feature and may depend on browser/provider behavior.
- Wispr Flow is a separate dictation application that types into the focused field. The repository contains no Wispr SDK/API integration or credentials; do not describe it as an AcciVoice integration.
- Manual text entry is always available and is sent to deterministic text analysis.
- No audio upload, server-side ASR adapter, provider selection, or transcription job exists. A real provider requires confirmed API access, credentials, budget, audio limits, and privacy/retention rules.

## Proposed reporter-facing progress and cross-module fields

Member 2 proposes:

- Hospital name appears only after acceptance; reassignment and decline details remain generic.
- Ambulance `ARRIVED` means at the accident scene; `AT_HOSPITAL` means at the receiving hospital. Patient handover needs a separate status if it must be represented.
- Hospital projection contains only care-coordination fields after verification. Reporter contact and identity documents are excluded from ordinary hospital access. Scene evidence needs separate authorization and access logs.
- Reporter progress notifications are delivered through Member 1's transactional outbox. Member 3 does not publish directly to reporters.
- Reporter information requests and replies require authenticated reporter ownership or a valid, unexpired incident-scoped guest credential.

These proposals need team approval. In particular, hospital API response projection, status enums, information-request routes, evidence access, and outbox event shape are not finalized here.

## Current gaps and dependencies

| Work | State | Dependency / next decision |
|---|---|---|
| Reporter report/review/submit, auth, My Reports and guest tracking | Existing; incremental fixes committed locally | Shared auth stays with Member 1 |
| Browser/third-party voice input and manual fallback | Existing; copy clarified | Wispr API entitlement and ASR provider decision |
| Deterministic extraction and correction | Existing | Evaluation corpus now records field-level baseline; provider/model changes require measured evidence |
| Structured vehicle type, plate and description | Additive implementation in this branch | Shared API/schema review; plate-image storage contract |
| GPS, accuracy and place-based coordinate fallback | Existing | Manual pin requires agreed `location_source` semantics and API support |
| Identity proof and scene evidence upload | Not implemented | Private storage, authorization, accepted documents, scanning, limits, retention, audit and access contract |
| Police information request / reporter reply | Not implemented | Member 1 request/response API, ownership and status lifecycle |
| Reporter notification inbox/delivery | Not implemented | Member 1 durable outbox, authorized event contract and delivery channel |
| Hospital identity, progress and hospital projection | Reporter name gating committed locally; shared contract pending | Member 1 server-side verification gate and team approval of Member 2 proposal |

## Extraction evaluation

The synthetic JSONL corpus at `backend/data/evaluation/reporter_extraction_v1.jsonl` covers Malayalam, English, Manglish, mixed script, negation, uncertainty, multiple vehicles, incomplete locations, and contradictory injury statements. Run the report from `backend` with `python -m scripts.evaluate_reporter_extraction`. It reports field exact-match, vehicle micro precision/recall/F1, and per-example mismatches. It is a small regression corpus, not representative user data or evidence of production accuracy. No score should be claimed until the evaluation has been run and reviewed.
