# AcciVoice Kerala — Frontend

Next.js 15 (App Router) · React 19 · TypeScript · Tailwind CSS 4

One app with four role-based areas: a mobile-first **witness** flow and desktop-first
**police**, **hospital** and **admin** consoles. It runs fully offline on mock data for
demos, or against the FastAPI backend in `../backend`.

> **Prototype.** Police, ambulance, hospital and traffic actions only update application
> state. No real emergency service is contacted. Every console says so on screen.

---

## Quick start

```bash
cd frontend
npm install
cp .env.example .env.local      # never commit .env.local
npm run dev                     # http://localhost:3000
```

With the default `.env.example` the app runs in **mock mode**: no backend needed, data
lives in the browser's localStorage, and demo accounts are pre-seeded.

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server on port 3000 |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run build` / `npm start` | Production build / serve it (use this for demos) |

## Configuration (`.env.local`)

| Variable | Default | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_USE_MOCK` | `true` | `false` = use the backend for everything |
| `NEXT_PUBLIC_API_URL` | `http://localhost:8000` | Backend base URL |
| `NEXT_PUBLIC_MOCK_ANALYZE` | same as `USE_MOCK` | `true` = keyword-based mock for `/api/analyze` only |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | unset | Optional browser key for Google Maps; OpenStreetMap is used when unset |
| `NEXT_PUBLIC_SUPABASE_URL` | unset | Supabase project URL, required for live authentication |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | unset | Public Supabase anon/publishable key, required for live authentication; never use a service-role key |

Restart the dev server after changing these.

---

## Areas and routes

| Area | Routes | Who |
| --- | --- | --- |
| Witness | `/` → `/report` → `/report/listening` → `/report/review` → `/report/details` → `/report/submitted` | Anyone; no account needed to start a report |
| Tracking | `/incidents/[id]`, `/reporter` (My Reports) | Witness on this device / signed-in reporter |
| Sign-in | `/login` (any role), `/create-account` (emailed claim link), `/reporter/login` | — |
| Police | `/control`, `/control/incidents`, `/control/incidents/[id]` (`/police` redirects) | Police |
| Hospital | `/hospital`, `/hospital/incidents/[id]` | Hospital staff (own hospital only) |
| Admin | `/admin`, `/admin/hospitals`, `/admin/hospitals/new`, `/admin/hospitals/[id]`, `/admin/police`, `/admin/district-admins`, `/admin/audit` | State admin; district admins see their district only |

### Who can do what

| | Police | Hospital | Admin |
| --- | --- | --- | --- |
| Police dispatch / arrival, traffic | ✅ | read-only | — |
| Officer voice update (check → confirm) | ✅ police & traffic only | — | — |
| Accept / decline the patient | read-only | ✅ | — |
| Ambulance request → dispatch → en route → arrived | read-only | ✅ after accepting | — |
| Resolve incident | ✅ | — | — |
| Hospitals and hospital users | — | — | ✅ state: all districts · district admin: own district |
| Police officer accounts (no public police sign-up) | — | — | ✅ state admin only |
| District admins | — | — | ✅ state admin only |
| Audit log | — | — | ✅ district admins see their district only |

**District administration:** the state admin sees every district (with a per-district table
and filters) and creates district admins; a district admin sees a "Ernakulam district admin"
badge and only their district's hospitals, staff, incidents and audit history. The backend
enforces this. Police can filter incidents by district. Districts never change which
hospital an emergency is sent to.

The nearest **active** hospital with a location is assigned automatically when a report
arrives (backend in live mode; the mock does the same).

---

## Running against the backend (live mode)

1. Configure `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in
   `.env.local`, then start the backend (see `../backend/README.md`). Configure the
   backend `SUPABASE_URL` to the same project and, only for legacy HS256 tokens,
   `SUPABASE_JWT_SECRET`. `CORS_ORIGINS` must include the frontend origin
   (`http://localhost:3000` is allowed by default).
2. Create the staff accounts the frontend signs in with:
   - Police: `python -m app.seed_demo_police` with `SUPABASE_SERVICE_ROLE_KEY` and `DEMO_POLICE_PASSWORD` set (12+ characters;
     default email `police@accivoice.demo`)
   - Admin: `python -m app.seed_admin` with `SUPABASE_SERVICE_ROLE_KEY` and `ADMIN_PASSWORD` set (16+ characters;
     default email `admin@accivoice.local`)
   - Hospitals and hospital staff: sign in as admin → **Hospitals** → add a hospital
     (with latitude/longitude, or it is never auto-assigned) → create its users.
3. In `frontend/.env.local`:
   ```env
   NEXT_PUBLIC_USE_MOCK=false
   NEXT_PUBLIC_API_URL=http://localhost:8000
   NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-public-anon-key
   ```

### Demo accounts (mock mode only)

| Role | Email | Password |
| --- | --- | --- |
| Police | `police@demo.in` | `demo1234` |
| Hospital (City Hospital) | `hospital@demo.in` | `demo1234` |
| Admin (state) | `admin@demo.in` | `demo1234` |
| District admin (Ernakulam) | `ekm.admin@demo.in` | `demo1234` |

The police and hospital sign-in pages offer "tap to fill" in mock mode; admins sign in at `/login`. Mock data can be cleared from the control
room sidebar (**Reset demo data**).

---

## How the frontend talks to the backend

All calls go through `lib/api.ts` (incidents), `lib/auth.tsx` (sign-in) and
`lib/admin.ts` (admin), using one fetch helper, `lib/http.ts`.

| Screen | Endpoint(s) |
| --- | --- |
| Done speaking / voice correction | `POST /api/analyze` |
| Submit report | `POST /api/incidents` (`name`, `phone`, `email` required; coordinates optional) |
| Guest live tracking | `GET /api/incidents/{id}/guest-tracking` with `X-Guest-Tracking-Token` |
| Signed-in tracking, My Reports | `GET /api/me/incidents[/{id}]` |
| Sign in / register / claim link | Supabase Auth, then `/api/auth/me`, `/api/auth/register`, `/api/auth/claim` |
| Police list, overview | `GET /api/incidents` |
| Police actions, resolve | `PATCH /api/incidents/{id}/response`, `POST …/voice-update`, `POST …/resolve` |
| Hospital desk | `GET /api/hospital/incidents[/{id}]`, `POST …/accept`, `…/decline`, `…/ambulance/{request\|dispatch\|en-route\|arrived}` |
| Admin | `/api/admin/hospitals[/{id}]`, `POST /api/admin/hospitals/{id}/users`, `PATCH /api/admin/users/{id}` |
| Admin → District admins, Audit log | `GET`/`POST /api/admin/district-admins`, `PATCH /api/admin/district-admins/{id}`, `GET /api/admin/audit-log` |
| District filters | `GET /api/districts` (static copy in `lib/districts.ts`), `?district=` on incidents/hospitals |
| Admin → Police | `GET`/`POST /api/admin/police-users`, `PATCH /api/admin/police-users/{id}` (**not yet in the backend**) |
| Facilities | `GET /api/facilities/nearby` |

### Sessions and tokens

- **One session per role**, stored in localStorage, so a single browser can run the whole
  demo side by side (witness, police, hospital, admin in separate tabs).
- Each area marks its role (`RequireRole` / `ActiveRole`); `lib/http.ts` attaches that
  role's JWT automatically — pages never handle tokens.
- `401` signs that role out (expired token); `403` "inactive" (deactivated by an admin)
  does the same. Other roles stay signed in.
- Live passwords: 8+ characters for reporters, 12+ for hospital staff (backend rules).

### What the witness sees

- The backend gives witnesses a **restricted progress view** (statuses, assigned hospital,
  event codes) — no transcript or contact data. The frontend never asks for more.
- A report made while signed in with the same email is linked automatically and tracked
  live. Guest reports receive an email with a secure live-tracking link and a separate,
  optional account-claim link. The tracking token is in the link fragment, removed from
  the address bar by `/track/[id]`, kept in memory, and sent in a request header; it is
  not stored in localStorage. Guests can track live without creating an account. The
  guest endpoint returns operational status and a safe timeline, not medical/contact data.
- If the guest opens the incident page on a device without the email token, the page can
  only show that device's saved copy, clearly marked **Saved copy**, not live.
- Contact details are required (backend contract). Coordinates come from the device or a
  recognised place — never invented; unknown places still submit.
- Hospitals never see the witness's contact details.

---

## Verification (last run 2026-11-29)

| Check | Result |
| --- | --- |
| `npm run typecheck`, `npm run build` (clean checkout) | pass (28 routes) |
| Backend `pytest` | 102 passed |
| Full storyline on a fresh backend: report → AI → auto-assigned hospital → live police alert → dispatch → hospital accept + ambulance → witness live updates → resolve | 10/10 |
| Access control (API + page guards) | 21/21 |
| Mock-mode regression (all four roles) | pass |

Access checks covered: reporters can't reach police or hospital endpoints or other
reporters' incidents; guests can't read incidents; Hospital A can't read or act on
Hospital B's incidents; police can't accept for hospitals, change ambulances or manage
hospitals; signed-out visitors are sent to the right sign-in page.

---

## Backend handoff status

- Guest witnesses can use public `POST /api/analyze` before signing in.
- Declined hospital assignments are automatically offered to the next eligible nearby
  hospital; when none remain, the incident returns to `PENDING`.
- `GET /api/auth/me` includes `hospital_name` for hospital users.
- Admin staff lists load from `GET /api/admin/hospitals/{hospital_id}/users`.
- Maps use Google Maps when `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` is configured and
  OpenStreetMap otherwise.
- **Police accounts (pending):** there is no public police sign-up; admins create officers at
  `/admin/police`. This works in mock mode. Live mode needs `GET`/`POST /api/admin/police-users`
  and `PATCH /api/admin/police-users/{id}` (name, email, password 12+, `is_active`), returning the
  same user shape as hospital staff. Until then the page says the server can't manage police
  accounts yet, and officers use the seeded police account.
- Keep `VoiceButton.tsx`: it provides browser speech input with the existing
  `onTranscript` and `onListeningChange` callbacks used by reporting and response flows.

## Project layout

```text
app/
  (citizen)/        witness flow, guest/reporter tracking, sign-in pages (mobile-first, light theme)
  control/          police control room (login + (room) behind police sign-in)
  hospital/         hospital desk (login + (desk) behind hospital sign-in)
  admin/            admin console ((console) behind admin sign-in)
components/         shared UI; control/ (dark ops UI, maps, response tabs); admin/
lib/
  api.ts            incidents, tracking, hospital actions (mock or live)
  auth.tsx          sign-in, per-role sessions
  admin.ts          hospitals and hospital users
  http.ts           fetch helper (token, 401/403 handling)
  mock.ts           in-browser mock backend mirroring the API rules
  geo.ts, hooks.ts, session.ts, config.ts, format.ts, report-store.tsx
types/incident.ts   shared data contract
```
