import type {
  AccidentAnalysis,
  AssignedHospital,
  CreateIncidentRequest,
  Facility,
  FacilityType,
  GuestTrackingProgress,
  Incident,
  NearbyFacility,
  Priority,
  RejectReason,
  ResponseUpdate,
  TimelineEvent,
  VoiceUpdateResult,
} from "@/types/incident";
import { FACILITIES, KOCHI_CENTER, coordsFor, nearby } from "./geo";
import {
  type AmbulanceAction,
  mockAmbulanceAction,
  mockHospitalDecision,
  mockHospitalIncident,
  mockHospitalIncidents,
  mockAnalyze,
  mockCreateIncident,
  mockGetIncident,
  mockListIncidents,
  mockReject,
  mockRequestHospital,
  mockResolve,
  mockUpdateResponse,
  mockVerify,
  mockVoiceUpdate,
  parseVoiceUpdate,
} from "./mock";

import { MOCK_ANALYZE, USE_MOCK } from "./config";
import { request } from "./http";
import { getActiveRole, getToken, readSessions } from "./session";
import { supabaseAuth } from "./supabase-auth";

export { MOCK_ANALYZE, USE_MOCK };

// ---- Backend → frontend shape ------------------------------------------------------

/** What the FastAPI backend actually returns (see backend/app/schemas/incident.py). */
interface BackendEvent {
  timestamp: string;
  event: string; // code, e.g. "POLICE_STATUS_UPDATED"
  message: string;
}
type BackendIncident = Omit<Incident, "timeline" | "selected_hospital" | "selected_ambulance"> & {
  timeline: BackendEvent[];
};

/** Backend stores UTC without a zone ("2026-11-28T16:20:00"); make it unambiguous. */
const utc = (t: string) => (/[zZ]|[+-]\d\d:?\d\d$/.test(t) ? t : `${t}Z`);

const ACTOR: Record<string, string> = {
  ACCIDENT_REPORTED: "Witness",
  POLICE_VERIFIED: "Control room",
  REPORT_REJECTED: "Control room",
  HOSPITAL_WITHDRAWN: "Control room",
  OFFICER_VOICE_UPDATE: "Officer (voice)",
  INCIDENT_RESPONDING: "System",
  INCIDENT_RESOLVED: "Control room",
};

const HOSPITAL_SEP = ": ";
const AMBULANCE_DISPATCHED = / dispatched$/;

function normalizeIncident(b: BackendIncident): Incident {
  const events = [...(b.timeline ?? [])].sort((x, y) => x.timestamp.localeCompare(y.timestamp));

  // Voice updates log the same transcript once per changed field — show it once.
  const timeline: TimelineEvent[] = [];
  for (const e of events) {
    const time = utc(e.timestamp);
    const prev = timeline[timeline.length - 1];
    if (prev && prev.event === e.message && prev.time.slice(0, 19) === time.slice(0, 19)) continue;
    timeline.push({ time, event: e.message, actor: ACTOR[e.event], code: e.event });
  }

  // The backend has no selected_hospital / selected_ambulance columns; recover them
  // from the messages this frontend sends with those actions.
  const lastMsg = (code: string, test: (m: string) => boolean) =>
    [...events].reverse().find((e) => e.event === code && test(e.message))?.message;
  const hospitalMsg = lastMsg("HOSPITAL_STATUS_UPDATED", (m) => m.includes(HOSPITAL_SEP));
  // Assignment events are the authoritative source after a decline. In particular,
  // a pending event must clear the previously assigned hospital from the UI.
  const assignment = [...events].reverse().find((e) =>
    ["HOSPITAL_ASSIGNED", "HOSPITAL_REASSIGNED", "HOSPITAL_REASSIGNMENT_PENDING"].includes(e.event),
  );
  const assigned = assignment?.event === "HOSPITAL_REASSIGNMENT_PENDING"
    ? null
    : assignment?.message.replace(/^Incident (?:reassigned|assigned) to /, "") ??
      lastMsg("HOSPITAL_ASSIGNED", (m) => m.startsWith("Incident assigned to "))?.replace("Incident assigned to ", "");
  const ambulanceMsg =
    lastMsg("AMBULANCE_DISPATCHED", (m) => AMBULANCE_DISPATCHED.test(m)) ??
    lastMsg("AMBULANCE_STATUS_UPDATED", (m) => AMBULANCE_DISPATCHED.test(m));

  // Backend starts traffic at NORMAL. Until someone changes it, show "not needed"
  // (no blockage reported) or "blocked" (witness reported a blockage).
  const trafficTouched = events.some((e) => e.event === "TRAFFIC_STATUS_UPDATED");
  const traffic_status =
    b.traffic_status === "NORMAL" && !trafficTouched ? (b.road_blocked ? "BLOCKED" : "NOT_REQUIRED") : b.traffic_status;

  return {
    ...b,
    priority: PRIORITIES.includes(b.priority) ? b.priority : "MEDIUM",
    traffic_status,
    selected_hospital: b.hospital?.name ?? (assignment
      ? assigned
      : (["NOT_REQUIRED", "DECLINED"].includes(b.hospital_status)
        ? null
        : (hospitalMsg ? hospitalMsg.split(HOSPITAL_SEP)[0] : assigned) ?? null)),
    selected_ambulance: ambulanceMsg ? ambulanceMsg.replace(AMBULANCE_DISPATCHED, "") : null,
    timeline,
    created_at: utc(b.created_at),
    updated_at: utc(b.updated_at),
  };
}

/** Readable timeline text for each status the control room sets. */
const ACTION_MESSAGE: Record<string, Record<string, string>> = {
  police_status: { DISPATCHED: "Police dispatched", ARRIVED: "Police arrived at scene" },
  ambulance_status: {
    REQUESTED: "Ambulance requested",
    EN_ROUTE: "Ambulance en route",
    ARRIVED: "Ambulance arrived at scene",
    TRANSPORTING: "Patient is being taken to hospital",
    AT_HOSPITAL: "Patient handed over at the hospital",
  },
  hospital_status: {
    NOTIFIED: "Notified of incoming patient",
    ACCEPTED: "Accepted patient",
    NOT_REQUIRED: "Declined — unable to receive patient",
  },
  traffic_status: {
    BLOCKED: "Road blockage confirmed",
    DIVERSION_INITIATED: "Traffic diversion initiated",
    NORMAL: "Road cleared — traffic normal",
  },
};

/** Frontend ResponseUpdate → backend ResponseUpdate (which rejects unknown fields). */
function toBackendPatch(patch: ResponseUpdate, current?: Incident | null) {
  const body: Record<string, string> = {};
  const fields = ["police_status", "ambulance_status", "hospital_status", "traffic_status"] as const;
  for (const f of fields) {
    const v = patch[f];
    // NOT_REQUIRED for traffic is a frontend-only display value.
    if (v && !(f === "traffic_status" && v === "NOT_REQUIRED")) body[f] = v;
  }
  const changed = Object.keys(body);
  if (changed.length === 1) {
    const [f] = changed;
    const v = body[f];
    if (f === "ambulance_status" && v === "DISPATCHED") {
      body.message = `${patch.selected_ambulance ?? "Ambulance"} dispatched`;
    } else if (ACTION_MESSAGE[f]?.[v]) {
      body.message = ACTION_MESSAGE[f][v];
    }
  }
  const hospital = patch.selected_hospital || current?.selected_hospital;
  if (body.hospital_status && hospital) body.hospital_name = hospital;
  return body;
}

// ---- Witness flow ----------------------------------------------------------------

/**
 * Build the transcript sent to the AI when the witness corrects something by voice.
 * The original words are kept and the correction is appended, so the AI pipeline
 * can re-extract using both.
 */
export function withCorrection(transcript: string, correction: string): string {
  return `${transcript.trim()}\n\nCorrection from witness: ${correction.trim()}`;
}

/** The backend refused analysis because nobody is signed in (it currently requires a reporter). */
export class SignInRequiredError extends Error {
  constructor() {
    super("The server needs you to sign in before it can understand your report.");
    this.name = "SignInRequiredError";
  }
}

export async function analyze(transcript: string): Promise<AccidentAnalysis> {
  if (MOCK_ANALYZE) return mockAnalyze(transcript);
  const signedIn = USE_MOCK
    ? Boolean(getToken("reporter"))
    : Boolean(await supabaseAuth.getAccessToken());
  try {
    const data = await request<Partial<AccidentAnalysis>>("/api/analyze", {
      method: "POST",
      body: JSON.stringify({ transcript }),
    });
    return normalizeAnalysis(data, transcript);
  } catch (e) {
    // A guest gets 401 from /api/analyze; a signed-in reporter's 401 means an expired
    // session, which lib/http already handled (they are signed out and asked again).
    if (!signedIn && e instanceof Error && /authentication/i.test(e.message)) throw new SignInRequiredError();
    throw e;
  }
}

/** Where the incident is: the witness's device position, else the named place if known. */
/** Where the pin came from: the phone's GPS (with accuracy) or the centre of a named place. */
export function locationMeta(
  body: Pick<CreateIncidentRequest, "latitude" | "longitude" | "location_source" | "location_accuracy_m">,
  point: [number, number] | null,
): { location_source: "GPS" | "PLACE" | null; location_accuracy_m: number | null } {
  if (!point) return { location_source: null, location_accuracy_m: null };
  const gps = body.latitude != null && body.longitude != null && body.location_source !== "PLACE";
  return gps
    ? { location_source: "GPS", location_accuracy_m: body.location_accuracy_m ?? null }
    : { location_source: "PLACE", location_accuracy_m: null };
}

export function incidentCoords(body: Pick<CreateIncidentRequest, "latitude" | "longitude" | "location">) {
  if (body.latitude != null && body.longitude != null) return [body.latitude, body.longitude] as [number, number];
  return coordsFor(body.location);
}

// ---- Reporter progress (the backend's restricted view for witnesses) -------------------

/** POST /api/incidents and /api/me/incidents return this — no transcript, no contact data. */
interface BackendProgress {
  incident_id: string;
  location: string;
  priority: Priority;
  status: string;
  police_status: string;
  ambulance_status: string;
  hospital_status: string;
  traffic_status: string;
  verification_status?: Incident["verification_status"];
  hospital?: AssignedHospital | null;
  timeline: { timestamp: string; event: string }[];
  created_at: string;
  updated_at: string;
}

/** Witness-facing wording for backend event codes (progress timelines carry codes only). */
const EVENT_TEXT: Record<string, string> = {
  ACCIDENT_REPORTED: "Accident reported",
  HOSPITAL_ASSIGNED: "Nearest hospital assigned",
  HOSPITAL_NOTIFIED: "Hospital notified",
  HOSPITAL_ACCEPTED: "Hospital accepted",
  HOSPITAL_DECLINED: "Hospital declined — finding another",
  HOSPITAL_STATUS_UPDATED: "Hospital response updated",
  POLICE_STATUS_UPDATED: "Police response updated",
  AMBULANCE_REQUESTED: "Ambulance requested",
  AMBULANCE_DISPATCHED: "Ambulance dispatched",
  AMBULANCE_EN_ROUTE: "Ambulance en route",
  AMBULANCE_ARRIVED: "Ambulance arrived",
  AMBULANCE_TRANSPORTING: "Patient is being taken to hospital",
  AMBULANCE_AT_HOSPITAL: "Patient handed over at the hospital",
  AMBULANCE_STATUS_UPDATED: "Ambulance response updated",
  TRAFFIC_STATUS_UPDATED: "Traffic response updated",
  INCIDENT_RESPONDING: "Emergency response under way",
  OFFICER_VOICE_UPDATE: "Officer update received",
  INCIDENT_RESOLVED: "Incident resolved",
  POLICE_VERIFIED: "Police verified the report",
  REPORT_REJECTED: "Report closed by police",
  HOSPITAL_WITHDRAWN: "Hospital alert withdrawn",
};
const humanize = (code: string) => code.charAt(0) + code.slice(1).toLowerCase().replace(/_/g, " ");

/** What the witness entered — kept only on their device, shown alongside live progress. */
type WitnessDetails = Pick<Incident, "transcript" | "vehicles" | "vehicle_details" | "injury_reported" | "road_blocked"> &
  Partial<Pick<Incident, "latitude" | "longitude">>;

function normalizeProgress(p: BackendProgress, local?: Partial<Incident>): Incident {
  const timeline: TimelineEvent[] = [...p.timeline]
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp))
    .map((e) => ({ time: utc(e.timestamp), event: EVENT_TEXT[e.event] ?? humanize(e.event), code: e.event, actor: ACTOR[e.event] }));
  const roadBlocked = local?.road_blocked;
  const trafficTouched = p.timeline.some((e) => e.event === "TRAFFIC_STATUS_UPDATED");
  return {
    id: p.incident_id,
    transcript: local?.transcript ?? "",
    location: p.location,
    latitude: local?.latitude ?? null,
    longitude: local?.longitude ?? null,
    vehicles: local?.vehicles ?? [],
    vehicle_details: local?.vehicle_details ?? [],
    injury_reported: local?.injury_reported ?? false,
    road_blocked: roadBlocked ?? false,
    priority: PRIORITIES.includes(p.priority) ? p.priority : "MEDIUM",
    status: p.status,
    police_status: p.police_status,
    ambulance_status: p.ambulance_status,
    hospital_status: p.hospital_status,
    verification_status: p.verification_status,
    traffic_status:
      p.traffic_status === "NORMAL" && !trafficTouched && roadBlocked !== undefined
        ? roadBlocked
          ? "BLOCKED"
          : "NOT_REQUIRED"
        : p.traffic_status,
    hospital: p.hospital ?? null,
    selected_hospital: p.hospital?.name ?? null,
    timeline,
    created_at: utc(p.created_at),
    updated_at: utc(p.updated_at),
    limited: true,
    witnessDetails: Boolean(local),
  };
}

// Snapshots of reports made on this device, so a guest still sees what they sent
// (and the last known status) — the backend only shares live progress after sign-in.
const SNAPSHOT_KEY = "accivoice.myReports.v2";

function loadSnapshots(): Record<string, { incident: Incident; email: string | null }> {
  try {
    return JSON.parse(localStorage.getItem(SNAPSHOT_KEY) ?? "{}");
  } catch {
    return {};
  }
}

function saveSnapshot(incident: Incident, email?: string | null) {
  try {
    const all = loadSnapshots();
    all[incident.id] = { incident, email: email?.trim().toLowerCase() || null };
    localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(all));
  } catch {
    /* storage full or blocked — the emailed link still works */
  }
}

const witnessDetails = (i?: Incident): WitnessDetails | undefined =>
  i && i.witnessDetails !== false
    ? {
        transcript: i.transcript,
        vehicles: i.vehicles,
        vehicle_details: i.vehicle_details ?? [],
        injury_reported: i.injury_reported,
        road_blocked: i.road_blocked,
        latitude: i.latitude,
        longitude: i.longitude,
      }
    : undefined;

export async function createIncident(body: CreateIncidentRequest): Promise<Incident> {
  if (USE_MOCK) return mockCreateIncident(body);
  if (!body.location) throw new Error("Please say where the accident happened before sending.");
  if (!body.reporter_name || !body.reporter_phone || !body.reporter_email)
    throw new Error("Name, phone and email are needed to send the report.");
  // Coordinates are optional: device position, else a known place — never invented.
  const point = incidentCoords(body);
  const p = await request<BackendProgress>("/api/incidents", {
    method: "POST",
    body: JSON.stringify({
      name: body.reporter_name,
      phone: body.reporter_phone,
      email: body.reporter_email,
      transcript: body.transcript,
      location: body.location,
      latitude: point?.[0] ?? null,
      longitude: point?.[1] ?? null,
      ...locationMeta(body, point),
      vehicles: body.vehicles,
      vehicle_details: body.vehicle_details ?? [],
      injury_reported: body.injury_reported,
      road_blocked: body.road_blocked,
      priority: body.priority,
    }),
  });
  const incident = normalizeProgress(p, {
    transcript: body.transcript,
    vehicles: body.vehicles,
    vehicle_details: body.vehicle_details ?? [],
    injury_reported: body.injury_reported,
    road_blocked: body.road_blocked,
    latitude: point?.[0] ?? null,
    longitude: point?.[1] ?? null,
  });
  saveSnapshot(incident, body.reporter_email);
  return incident;
}

/** The signed-in reporter's reports (live: reports linked to their account). */
export async function myReports(email: string): Promise<Incident[]> {
  const e = email.trim().toLowerCase();
  if (USE_MOCK) return (await mockListIncidents()).filter((i) => i.reporter_email === e);
  const snaps = loadSnapshots();
  const list = await request<BackendProgress[]>("/api/me/incidents");
  return list.map((p) => normalizeProgress(p, witnessDetails(snaps[p.incident_id]?.incident)));
}

/**
 * Witness tracking. Signed-in reporters get live progress for reports linked to
 * their account; otherwise we show this device's snapshot, marked as not live.
 */
// Reports this tab already learned aren't linked to the signed-in account (avoid 404 polling).
const notLinked = new Set<string>();

async function trackIncident(id: string): Promise<Incident> {
  const snap = loadSnapshots()[id]?.incident;
  const token = USE_MOCK ? getToken("reporter") : await supabaseAuth.getAccessToken();
  if (token && !notLinked.has(`${token}:${id}`)) {
    try {
      const p = await request<BackendProgress>(`/api/me/incidents/${encodeURIComponent(id)}`);
      const live = normalizeProgress(p, witnessDetails(snap));
      if (snap) saveSnapshot(live, loadSnapshots()[id]?.email);
      return live;
    } catch (e) {
      if (!snap) throw e;
      notLinked.add(`${token}:${id}`);
    }
  }
  if (snap) return { ...snap, notLive: true };
  throw new Error("Sign in with the account linked to this report to see live updates.");
}

export async function getIncident(id: string): Promise<Incident> {
  if (USE_MOCK) return mockGetIncident(id);
  if (getActiveRole() === "reporter") return trackIncident(id);
  return normalizeIncident(await request<BackendIncident>(`/api/incidents/${encodeURIComponent(id)}`));
}

/** Public guest tracking uses its own incident-scoped credential, never a reporter JWT. */
export async function getGuestTracking(id: string, trackingToken: string): Promise<GuestTrackingProgress> {
  const progress = await request<GuestTrackingProgress>(
    `/api/incidents/${encodeURIComponent(id)}/guest-tracking`,
    { headers: { "X-Guest-Tracking-Token": trackingToken } },
    { attachSession: false },
  );
  return {
    ...progress,
    created_at: utc(progress.created_at),
    updated_at: utc(progress.updated_at),
    timeline: progress.timeline.map((event) => ({ ...event, timestamp: utc(event.timestamp) })),
  };
}

const PRIORITIES: Priority[] = ["CRITICAL", "HIGH", "MEDIUM", "LOW"];

/** Guard against missing/odd fields so the UI never crashes on partial AI output. */
function normalizeAnalysis(
  data: Partial<AccidentAnalysis>,
  transcript: string,
): AccidentAnalysis {
  const priority = String(data.priority ?? "").toUpperCase() as Priority;
  return {
    transcript: data.transcript ?? transcript,
    location: data.location || null,
    vehicles: Array.isArray(data.vehicles) ? data.vehicles : [],
    injury_reported: Boolean(data.injury_reported),
    road_blocked: Boolean(data.road_blocked),
    priority: PRIORITIES.includes(priority) ? priority : "MEDIUM",
    missing_fields: Array.isArray(data.missing_fields) ? data.missing_fields : [],
    uncertain_fields: Array.isArray(data.uncertain_fields) ? data.uncertain_fields : [],
  };
}

// ---- Control room ---------------------------------------------------------------

/**
 * All incidents (police, state admin) or, for a district admin, only their district —
 * the backend enforces that. `district` narrows the list further.
 */
export async function listIncidents(district?: string | null): Promise<Incident[]> {
  if (USE_MOCK) {
    const all = await mockListIncidents();
    const scope = mockAdminScope() ?? district;
    return scope ? all.filter((i) => i.district === scope) : all;
  }
  const q = district ? `?district=${encodeURIComponent(district)}` : "";
  return (await request<BackendIncident[]>(`/api/incidents${q}`)).map(normalizeIncident);
}

/** Mock mode: a signed-in district admin's district, when the active area is the admin console. */
function mockAdminScope(): string | null {
  if (getActiveRole() !== "admin") return null;
  return readSessions().admin?.user.district ?? null;
}

/** PATCH /api/incidents/{id}/response — set any response status / selected unit. */
export async function updateResponse(
  id: string,
  patch: ResponseUpdate,
  current?: Incident | null,
  actor = "Control room",
): Promise<Incident> {
  // Hospital and ambulance belong to the assigned hospital (backend returns 403 to police).
  patch = policeOnly(patch);
  if (USE_MOCK) return mockUpdateResponse(id, patch, actor);
  const b = await request<BackendIncident>(`/api/incidents/${encodeURIComponent(id)}/response`, {
    method: "PATCH",
    body: JSON.stringify(toBackendPatch(patch, current)),
  });
  return normalizeIncident(b);
}

/**
 * POST /api/incidents/{id}/voice-update.
 * The backend applies statuses it is given; until the AI pipeline parses officer
 * speech server-side, the frontend extracts them with a keyword parser.
 */
export async function voiceUpdate(id: string, transcript: string): Promise<VoiceUpdateResult> {
  if (USE_MOCK) return mockVoiceUpdate(id, transcript);
  const before = await getIncident(id);
  const parsed = policeOnly(parseVoiceUpdate(transcript));
  const statuses = Object.fromEntries(
    Object.entries(parsed).filter(([k, v]) => k.endsWith("_status") && v !== before[k as keyof Incident]),
  );
  const res = await request<BackendIncident | { incident: BackendIncident }>(
    `/api/incidents/${encodeURIComponent(id)}/voice-update`,
    { method: "POST", body: JSON.stringify({ transcript, ...statuses }) },
  );
  const incident = normalizeIncident("incident" in res ? res.incident : res);
  const applied = Object.fromEntries(
    Object.keys(statuses)
      .filter((k) => incident[k as keyof Incident] !== before[k as keyof Incident])
      .map((k) => [k, incident[k as keyof Incident]]),
  ) as ResponseUpdate;
  return { applied, incident };
}

// ---- Police-first verification ----------------------------------------------------

/** POST /api/incidents/{id}/verify — police confirm the report is genuine. */
export async function verifyReport(id: string): Promise<Incident> {
  if (USE_MOCK) return mockVerify(id);
  return normalizeIncident(
    await request<BackendIncident>(`/api/incidents/${encodeURIComponent(id)}/verify`, { method: "POST" }),
  );
}

/** POST /api/incidents/{id}/reject — close a false or duplicate report (withdraws any hospital pre-alert). */
export async function rejectReport(id: string, reason: RejectReason, note?: string): Promise<Incident> {
  if (USE_MOCK) return mockReject(id, reason, note);
  return normalizeIncident(
    await request<BackendIncident>(`/api/incidents/${encodeURIComponent(id)}/reject`, {
      method: "POST",
      body: JSON.stringify({ reason, note: note?.trim() || null }),
    }),
  );
}

/** POST /api/incidents/{id}/request-hospital — police ask for the nearest hospital. */
export async function requestHospital(id: string): Promise<Incident> {
  if (USE_MOCK) return mockRequestHospital(id);
  return normalizeIncident(
    await request<BackendIncident>(`/api/incidents/${encodeURIComponent(id)}/request-hospital`, { method: "POST" }),
  );
}

export async function resolveIncident(id: string): Promise<Incident> {
  if (USE_MOCK) return mockResolve(id);
  return normalizeIncident(
    await request<BackendIncident>(`/api/incidents/${encodeURIComponent(id)}/resolve`, { method: "POST" }),
  );
}

/** Fields police may set (hospital & ambulance are the hospital's). */
export function policeOnly(patch: ResponseUpdate): ResponseUpdate {
  const { police_status, traffic_status } = patch;
  return Object.fromEntries(
    Object.entries({ police_status, traffic_status }).filter(([, v]) => v !== undefined),
  ) as ResponseUpdate;
}

// ---- Hospital desk (/api/hospital — only the signed-in hospital's incidents) ----------

export type { AmbulanceAction };

export async function hospitalIncidents(hospital: string): Promise<Incident[]> {
  if (USE_MOCK) return mockHospitalIncidents(hospital);
  return (await request<BackendIncident[]>("/api/hospital/incidents")).map(normalizeIncident);
}

export async function hospitalIncident(id: string, hospital: string): Promise<Incident> {
  if (USE_MOCK) return mockHospitalIncident(id, hospital);
  return normalizeIncident(await request<BackendIncident>(`/api/hospital/incidents/${encodeURIComponent(id)}`));
}

export async function hospitalDecision(id: string, hospital: string, accept: boolean): Promise<Incident> {
  if (USE_MOCK) return mockHospitalDecision(id, hospital, accept);
  const b = await request<BackendIncident>(
    `/api/hospital/incidents/${encodeURIComponent(id)}/${accept ? "accept" : "decline"}`,
    {
      method: "POST",
      body: JSON.stringify({
        message: accept ? `${hospital}: Accepted patient` : `${hospital}: Declined — unable to receive patient`,
      }),
    },
  );
  return normalizeIncident(b);
}

const AMBULANCE_TEXT: Record<AmbulanceAction, string> = {
  request: "Ambulance requested",
  dispatch: "Ambulance dispatched",
  "en-route": "Ambulance en route",
  arrived: "Ambulance arrived at scene",
  transporting: "Patient is being taken to hospital",
  "at-hospital": "Patient handed over at the hospital",
};

export async function ambulanceAction(id: string, hospital: string, action: AmbulanceAction, unit?: string): Promise<Incident> {
  if (USE_MOCK) return mockAmbulanceAction(id, hospital, action, unit);
  const b = await request<BackendIncident>(
    `/api/hospital/incidents/${encodeURIComponent(id)}/ambulance/${action}`,
    {
      method: "POST",
      // The unit name rides in the event message (the backend has no unit column).
      body: JSON.stringify({ message: action === "dispatch" && unit ? `${unit} dispatched` : AMBULANCE_TEXT[action] }),
    },
  );
  return normalizeIncident(b);
}

// ---- Facilities -----------------------------------------------------------------

interface BackendFacility extends Facility {
  distance_km: number;
}

/** Nearest facilities of a type — from the backend's dataset when it's live. */
export async function nearbyFacilities(
  point: [number, number],
  type: FacilityType,
  limit = 3,
): Promise<NearbyFacility[]> {
  if (USE_MOCK) return nearby(point, type, limit);
  const q = new URLSearchParams({
    latitude: String(point[0]),
    longitude: String(point[1]),
    type,
    radius_km: "50",
  });
  const list = await request<BackendFacility[]>(`/api/facilities/nearby?${q}`);
  return list.slice(0, limit).map(({ distance_km, ...f }) => ({ ...f, distance: distance_km }));
}

/** All facilities for the map. */
export async function allFacilities(): Promise<Facility[]> {
  if (USE_MOCK) return FACILITIES;
  const q = new URLSearchParams({
    latitude: String(KOCHI_CENTER[0]),
    longitude: String(KOCHI_CENTER[1]),
    radius_km: "100",
  });
  return (await request<BackendFacility[]>(`/api/facilities/nearby?${q}`)).map(({ distance_km: _d, ...f }) => f);
}
