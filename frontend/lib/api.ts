import type {
  AccidentAnalysis,
  CreateIncidentRequest,
  Facility,
  FacilityType,
  Incident,
  NearbyFacility,
  Priority,
  ResponseUpdate,
  TimelineEvent,
  VoiceUpdateResult,
} from "@/types/incident";
import { FACILITIES, KOCHI_CENTER, coordsFor, nearby } from "./geo";
import {
  mockAnalyze,
  mockCreateIncident,
  mockGetIncident,
  mockListIncidents,
  mockResolve,
  mockUpdateResponse,
  mockVoiceUpdate,
  parseVoiceUpdate,
} from "./mock";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

/** true = incidents/response use the in-browser mock instead of the backend. */
export const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK !== "false";

/**
 * /api/analyze belongs to the AI pipeline and may land later than the incident API.
 * Defaults to USE_MOCK; set NEXT_PUBLIC_MOCK_ANALYZE=true to use the real incident
 * backend with mock extraction.
 */
export const MOCK_ANALYZE =
  process.env.NEXT_PUBLIC_MOCK_ANALYZE !== undefined
    ? process.env.NEXT_PUBLIC_MOCK_ANALYZE === "true"
    : USE_MOCK;

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", ...init?.headers },
    });
  } catch {
    throw new Error("Can't reach the server. Check your connection and try again.");
  }
  if (!res.ok) throw new Error(await errorMessage(res));
  return res.json() as Promise<T>;
}

/** FastAPI errors look like {detail: string} or {detail: [{msg, loc}]}. */
async function errorMessage(res: Response): Promise<string> {
  try {
    const body = await res.json();
    if (typeof body?.detail === "string") return body.detail;
    if (Array.isArray(body?.detail))
      return body.detail.map((d: { msg?: string; loc?: unknown[] }) => `${d.loc?.slice(-1)[0] ?? "field"}: ${d.msg}`).join("; ");
  } catch {
    /* not JSON */
  }
  return `Request failed (${res.status} ${res.statusText})`;
}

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
  const ambulanceMsg = lastMsg("AMBULANCE_STATUS_UPDATED", (m) => AMBULANCE_DISPATCHED.test(m));

  // Backend starts traffic at NORMAL. Until someone changes it, show "not needed"
  // (no blockage reported) or "blocked" (witness reported a blockage).
  const trafficTouched = events.some((e) => e.event === "TRAFFIC_STATUS_UPDATED");
  const traffic_status =
    b.traffic_status === "NORMAL" && !trafficTouched ? (b.road_blocked ? "BLOCKED" : "NOT_REQUIRED") : b.traffic_status;

  return {
    ...b,
    priority: PRIORITIES.includes(b.priority) ? b.priority : "MEDIUM",
    traffic_status,
    selected_hospital:
      b.hospital?.name ?? (b.hospital_status !== "NOT_REQUIRED" && hospitalMsg ? hospitalMsg.split(HOSPITAL_SEP)[0] : null),
    selected_ambulance: ambulanceMsg ? ambulanceMsg.replace(AMBULANCE_DISPATCHED, "") : null,
    timeline,
    created_at: utc(b.created_at),
    updated_at: utc(b.updated_at),
  };
}

/** Readable timeline text for each status the control room sets. */
const ACTION_MESSAGE: Record<string, Record<string, string>> = {
  police_status: { DISPATCHED: "Police dispatched", ARRIVED: "Police arrived at scene" },
  ambulance_status: { REQUESTED: "Ambulance requested", EN_ROUTE: "Ambulance en route", ARRIVED: "Ambulance arrived at scene" },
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

export async function analyze(transcript: string): Promise<AccidentAnalysis> {
  if (MOCK_ANALYZE) return mockAnalyze(transcript);
  const data = await request<Partial<AccidentAnalysis>>("/api/analyze", {
    method: "POST",
    body: JSON.stringify({ transcript }),
  });
  return normalizeAnalysis(data, transcript);
}

/** Where the incident is: the witness's device position, else the named place if known. */
export function incidentCoords(body: Pick<CreateIncidentRequest, "latitude" | "longitude" | "location">) {
  if (body.latitude != null && body.longitude != null) return [body.latitude, body.longitude] as [number, number];
  return coordsFor(body.location);
}

export async function createIncident(body: CreateIncidentRequest): Promise<Incident> {
  const created = await createIncidentRaw(body);
  rememberReport(created.id, body.reporter_email);
  return created;
}

async function createIncidentRaw(body: CreateIncidentRequest): Promise<Incident> {
  if (USE_MOCK) return mockCreateIncident(body);
  if (!body.location) throw new Error("Please say where the accident happened before sending.");
  // Backend requires coordinates: witness's device first, then the known place.
  // Never invent a position — the UI asks the witness to share location instead.
  const point = incidentCoords(body);
  if (!point) throw new Error("We couldn't pin this location on the map. Please share your location and try again.");
  const [latitude, longitude] = point;
  const b = await request<BackendIncident>("/api/incidents", {
    method: "POST",
    // Reporter contact fields are not sent: the backend schema rejects unknown
    // fields until it adds them (see API spec for Member 3).
    body: JSON.stringify({
      transcript: body.transcript,
      location: body.location,
      latitude,
      longitude,
      vehicles: body.vehicles,
      injury_reported: body.injury_reported,
      road_blocked: body.road_blocked,
      priority: body.priority,
    }),
  });
  return normalizeIncident(b);
}

// The backend doesn't store reporter contact details yet, so remember which
// incidents were reported from this browser (and under which email).
const MY_REPORTS_KEY = "accivoice.myReports.v1";

function rememberReport(id: string, email?: string | null) {
  try {
    const list: { id: string; email: string | null }[] = JSON.parse(localStorage.getItem(MY_REPORTS_KEY) ?? "[]");
    list.unshift({ id, email: email?.trim().toLowerCase() || null });
    localStorage.setItem(MY_REPORTS_KEY, JSON.stringify(list.slice(0, 50)));
  } catch {
    /* storage full or blocked — tracking link still works */
  }
}

/** Reports filed under this email (mock: stored on the incident; live: this browser). */
export async function myReports(email: string): Promise<Incident[]> {
  const e = email.trim().toLowerCase();
  if (USE_MOCK) return (await mockListIncidents()).filter((i) => i.reporter_email === e);
  const ids: { id: string; email: string | null }[] = JSON.parse(localStorage.getItem(MY_REPORTS_KEY) ?? "[]");
  const mine = [...new Set(ids.filter((x) => x.email === e).map((x) => x.id))];
  const results = await Promise.allSettled(mine.map((id) => getIncident(id)));
  return results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
}

export async function getIncident(id: string): Promise<Incident> {
  if (USE_MOCK) return mockGetIncident(id);
  return normalizeIncident(await request<BackendIncident>(`/api/incidents/${encodeURIComponent(id)}`));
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

export async function listIncidents(): Promise<Incident[]> {
  if (USE_MOCK) return mockListIncidents();
  return (await request<BackendIncident[]>("/api/incidents")).map(normalizeIncident);
}

/** PATCH /api/incidents/{id}/response — set any response status / selected unit. */
export async function updateResponse(
  id: string,
  patch: ResponseUpdate,
  current?: Incident | null,
  actor = "Control room",
): Promise<Incident> {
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
  const parsed = parseVoiceUpdate(transcript);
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

export async function resolveIncident(id: string): Promise<Incident> {
  if (USE_MOCK) return mockResolve(id);
  return normalizeIncident(
    await request<BackendIncident>(`/api/incidents/${encodeURIComponent(id)}/resolve`, { method: "POST" }),
  );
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
