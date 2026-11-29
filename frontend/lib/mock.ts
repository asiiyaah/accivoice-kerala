/**
 * Mock backend used while the real API is being built (NEXT_PUBLIC_USE_MOCK=true).
 * Keyword-based extraction only — the real AI extraction lives in the backend.
 */
import type {
  AccidentAnalysis,
  CreateIncidentRequest,
  Incident,
  Priority,
  ResponseUpdate,
  VoiceUpdateResult,
} from "@/types/incident";
import { mockActiveHospitals } from "./admin";
import { districtFor } from "./districts";
import { FACILITIES, coordsFor, distanceKm } from "./geo";

const PLACES = [
  "Kakkanad Junction",
  "Kalamassery",
  "Edappally",
  "Vyttila",
  "Thevara",
  "Aluva",
  "Palarivattom",
  "Kaloor",
  "Infopark",
  "Thrikkakara",
  "MG Road",
];

const VEHICLES: Record<string, string[]> = {
  bike: ["bike", "motorcycle", "scooter", "two wheeler", "ബൈക്ക്", "സ്കൂട്ടർ"],
  car: ["car", "കാർ"],
  bus: ["bus", "ksrtc", "ബസ്"],
  lorry: ["lorry", "truck", "ലോറി"],
  auto: ["auto", "autorickshaw", "rickshaw", "ഓട്ടോ"],
  pedestrian: ["pedestrian", "walking", "nadannu", "കാൽനട"],
};

const INJURY = ["injur", "hurt", "bleed", "blood", "chora", "parikk", "പരിക്ക", "ചോര", "മുറിവ്", "രക്തസ്രാവം", "രക്തം വരുന്നു"];
const NO_INJURY = ["no injur", "not injured", "nobody injured", "no one injured", "parikk illa", "പരിക്കില്ല", "പരിക്കുകളില്ല", "ആർക്കും പരിക്കില്ല", "മുറിവില്ല", "രക്തസ്രാവമില്ല"];
const CRITICAL = ["unconscious", "not breathing", "bodham illa", "bodhamilla", "ബോധമില്ല", "critical", "serious", "trapped", "kudungi"];
const BLOCKED = ["block", "traffic jam", "road closed", "ബ്ലോക്ക്"];
const NOT_BLOCKED = ["not block", "no block", "road clear", "block illa", "ബ്ലോക്കില്ല"];

const includesAny = (text: string, words: string[]) => words.some((w) => text.includes(w));

function findPlaces(text: string): { place: string; negated: boolean }[] {
  const lower = text.toLowerCase();
  const found: { place: string; negated: boolean; idx: number }[] = [];
  for (const place of PLACES) {
    const key = place.split(" ")[0].toLowerCase();
    const idx = lower.indexOf(key);
    if (idx === -1) continue;
    const before = lower.slice(Math.max(0, idx - 6), idx);
    const after = lower.slice(idx + key.length, idx + key.length + 12);
    const negated = /not\s*$/.test(before) || /^\S*\s+alla/.test(after);
    found.push({ place, negated, idx });
  }
  const malayalamPlaces: [string, string][] = [
    ["കാക്കനാട്", "Kakkanad Junction"], ["ഇടപ്പള്ളി", "Edappally"], ["വൈറ്റില", "Vyttila"],
    ["തേവര", "Thevara"], ["ആലുവ", "Aluva"], ["കളമശ്ശേരി", "Kalamassery"],
    ["പാലാരിവട്ടം", "Palarivattom"], ["കലൂർ", "Kaloor"],
  ];
  for (const [alias, place] of malayalamPlaces) {
    const idx = lower.indexOf(alias);
    if (idx !== -1) found.push({ place, negated: false, idx });
  }
  return found.sort((a, b) => a.idx - b.idx);
}

export async function mockAnalyze(transcript: string): Promise<AccidentAnalysis> {
  await delay(900);
  const [original, correction = ""] = transcript.split("Correction from witness:");
  const text = original.toLowerCase();
  const fix = correction.toLowerCase();

  // Location: a non-negated place in the correction wins, otherwise the first place said.
  const fromFix = findPlaces(fix).find((p) => !p.negated);
  const fromOriginal = findPlaces(text)[0];
  const location = fromFix?.place ?? fromOriginal?.place ?? null;

  const vehicles = Object.entries(VEHICLES)
    .filter(([, words]) => includesAny(text + " " + fix, words))
    .map(([name]) => name);

  let injury = includesAny(text, INJURY) && !includesAny(text, NO_INJURY);
  if (includesAny(fix, NO_INJURY)) injury = false;
  else if (includesAny(fix, INJURY)) injury = true;

  let blocked = includesAny(text, BLOCKED) && !includesAny(text, NOT_BLOCKED);
  if (includesAny(fix, NOT_BLOCKED)) blocked = false;
  else if (includesAny(fix, BLOCKED)) blocked = true;

  const all = text + " " + fix;
  const missing: AccidentAnalysis["missing_fields"] = [];
  if (!location) missing.push("location");
  if (!vehicles.length) missing.push("vehicles");
  if (!includesAny(all, INJURY) && !includesAny(all, NO_INJURY)) missing.push("injury_reported");
  if (!includesAny(all, BLOCKED) && !includesAny(all, NOT_BLOCKED)) missing.push("road_blocked");

  const critical = includesAny(text + " " + fix, CRITICAL);
  const priority: Priority = critical ? "CRITICAL" : injury || blocked ? "HIGH" : "MEDIUM";

  return {
    transcript: transcript.trim(),
    location,
    vehicles,
    injury_reported: injury,
    road_blocked: blocked,
    priority,
    missing_fields: missing,
    uncertain_fields: [],
  };
}

// ---- Incidents ----------------------------------------------------------------
// Persisted in localStorage so the witness view and the control room (two tabs in
// the same browser) share one simulated backend. Nothing here contacts real services.

const STORE_KEY = "accivoice.mock.incidents.v4";

function load(): Record<string, Incident> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return withDistricts(JSON.parse(raw));
  } catch {
    /* fall through to seed */
  }
  const seeded = withDistricts(seed());
  save(seeded);
  return seeded;
}

/** Like the backend: an incident's district comes from where it happened. */
function withDistricts(all: Record<string, Incident>): Record<string, Incident> {
  for (const inc of Object.values(all)) {
    if (inc.district === undefined) inc.district = districtFor(inc.latitude, inc.longitude);
  }
  return all;
}

function save(all: Record<string, Incident>) {
  localStorage.setItem(STORE_KEY, JSON.stringify(all));
}

export function resetMockData() {
  localStorage.removeItem(STORE_KEY);
}

const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();

/** A few earlier incidents so the dashboard isn't empty at demo start. */
function seed(): Record<string, Incident> {
  const base = (id: string, loc: string, min: number, extra: Partial<Incident>): Incident => {
    const [lat, lon] = coordsFor(loc) ?? [null, null];
    return {
      id,
      transcript: "",
      location: loc,
      latitude: lat,
      longitude: lon,
      vehicles: ["car"],
      injury_reported: false,
      road_blocked: false,
      priority: "MEDIUM",
      status: "REPORTED",
      police_status: "PENDING",
      ambulance_status: "NOT_REQUIRED",
      hospital_status: "NOT_REQUIRED",
      traffic_status: "NOT_REQUIRED",
      selected_hospital: null,
      selected_ambulance: null,
      created_at: ago(min),
      updated_at: ago(min),
      timeline: [
        { time: ago(min), event: "Accident reported", actor: "Witness" },
        { time: ago(min), event: "Witness confirmed details", actor: "Witness" },
      ],
      ...extra,
    };
  };
  const list = [
    base("ACC-1021", "Aluva", 140, {
      transcript: "Aluva bypass-il lorry-um car-um idichu. Driver-kku parikk und.",
      vehicles: ["lorry", "car"],
      injury_reported: true,
      priority: "HIGH",
      status: "RESOLVED",
      police_status: "ARRIVED",
      ambulance_status: "ARRIVED",
      hospital_status: "ACCEPTED",
      selected_ambulance: "Ambulance Unit 4",
      selected_hospital: "District Hospital",
      updated_at: ago(95),
    }),
    base("ACC-1022", "Vyttila", 26, {
      transcript: "Vyttila hub-inte aduthu bus-um auto-um thammil idichu. Road block aanu.",
      vehicles: ["bus", "auto"],
      road_blocked: true,
      priority: "HIGH",
      status: "RESPONDING",
      police_status: "DISPATCHED",
      traffic_status: "DIVERSION_INITIATED",
      updated_at: ago(18),
    }),
    base("ACC-1023", "Edappally", 7, {
      transcript: "Edappally signal-il randu car thammil cheriya accident. Aarkum parikk illa.",
      vehicles: ["car"],
    }),
    base("ACC-1018", "Kalamassery", 300, {
      transcript: "Kalamassery HMT road-il bike thenni veenu. Rider-kku cheriya parikk.",
      vehicles: ["bike"],
      injury_reported: true,
      priority: "MEDIUM",
      status: "RESOLVED",
      police_status: "ARRIVED",
      ambulance_status: "ARRIVED",
      hospital_status: "ACCEPTED",
      selected_ambulance: "Ambulance Unit 2",
      selected_hospital: "Medical College Hospital",
      updated_at: ago(250),
    }),
    base("ACC-1020", "Infopark", 48, {
      transcript: "Infopark phase one gate-inte munnil car-um scooter-um idichu. Scooter yathrakkaran veenu kidakkunnu.",
      vehicles: ["car", "scooter"],
      injury_reported: true,
      priority: "CRITICAL",
      status: "RESPONDING",
      police_status: "ARRIVED",
      ambulance_status: "EN_ROUTE",
      hospital_status: "NOTIFIED",
      selected_ambulance: "Ambulance Unit 1",
      selected_hospital: "City Hospital",
      updated_at: ago(31),
    }),
    base("ACC-1019", "Palarivattom", 75, {
      transcript: "Palarivattom bypass-il auto-um car-um cheriya idi. Parikk illa, road clear aanu.",
      vehicles: ["auto", "car"],
      priority: "LOW",
      status: "RESPONDING",
      police_status: "DISPATCHED",
      updated_at: ago(70),
    }),
  ];
  list[0].timeline!.push(
    { time: ago(136), event: "Police dispatched", actor: "Control room" },
    { time: ago(135), event: "Ambulance Unit 4 dispatched", actor: "Control room" },
    { time: ago(128), event: "District Hospital notified", actor: "Control room" },
    { time: ago(122), event: "Ambulance arrived at scene", actor: "Ambulance team" },
    { time: ago(110), event: "District Hospital accepted patient", actor: "Hospital" },
    { time: ago(95), event: "Incident resolved", actor: "Control room" },
  );
  const byId = Object.fromEntries(list.map((i) => [i.id, i]));
  byId["ACC-1018"].timeline!.push(
    { time: ago(296), event: "Police dispatched", actor: "Control room" },
    { time: ago(295), event: "Ambulance Unit 2 dispatched", actor: "Control room" },
    { time: ago(290), event: "Medical College Hospital notified", actor: "Control room" },
    { time: ago(280), event: "Ambulance arrived at scene", actor: "Ambulance team" },
    { time: ago(265), event: "Medical College Hospital accepted patient", actor: "Hospital" },
    { time: ago(250), event: "Incident resolved", actor: "Control room" },
  );
  byId["ACC-1020"].timeline!.push(
    { time: ago(46), event: "Police dispatched", actor: "Control room" },
    { time: ago(45), event: "Ambulance Unit 1 dispatched", actor: "Control room" },
    { time: ago(44), event: "City Hospital notified", actor: "Control room" },
    { time: ago(38), event: "Police arrived at scene", actor: "Police" },
    { time: ago(31), event: "Ambulance en route", actor: "Ambulance team" },
  );
  byId["ACC-1019"].timeline!.push({ time: ago(70), event: "Police dispatched", actor: "Control room" });
  list[1].timeline!.push(
    { time: ago(22), event: "Police dispatched", actor: "Control room" },
    { time: ago(18), event: "Traffic diversion initiated", actor: "Traffic team" },
  );
  return Object.fromEntries(list.map((i) => [i.id, i]));
}

function nextId(all: Record<string, Incident>) {
  const max = Object.keys(all).reduce((m, id) => Math.max(m, Number(id.split("-")[1]) || 0), 1020);
  return `ACC-${max + 1}`;
}

function mustGet(all: Record<string, Incident>, id: string) {
  const inc = all[id];
  if (!inc) throw new Error(`Incident ${id} not found`);
  return inc;
}

export async function mockCreateIncident(body: CreateIncidentRequest): Promise<Incident> {
  await delay(700);
  const all = load();
  const id = nextId(all);
  const now = new Date().toISOString();
  // Same rule as the backend: device position first, then a known place, else none.
  const [lat, lon] =
    body.latitude != null && body.longitude != null ? [body.latitude, body.longitude] : (coordsFor(body.location) ?? [null, null]);
  const incident: Incident = {
    id,
    transcript: body.transcript,
    location: body.location ?? "Unknown location",
    latitude: lat,
    longitude: lon,
    vehicles: body.vehicles,
    injury_reported: body.injury_reported,
    road_blocked: body.road_blocked,
    priority: body.priority,
    reporter_name: body.reporter_name ?? null,
    reporter_phone: body.reporter_phone ?? null,
    reporter_email: body.reporter_email?.trim().toLowerCase() || null,
    status: "REPORTED",
    police_status: "PENDING",
    // Like the backend: ambulance starts not required; the assigned hospital requests it.
    ambulance_status: "NOT_REQUIRED",
    hospital_status: "NOT_REQUIRED",
    traffic_status: body.road_blocked ? "BLOCKED" : "NOT_REQUIRED",
    selected_hospital: null,
    selected_ambulance: null,
    timeline: [
      { time: now, event: "Accident reported", actor: "Witness" },
      { time: now, event: "Witness confirmed details", actor: "Witness" },
    ],
    created_at: now,
    updated_at: now,
  };
  // Like the backend: assign and notify the nearest hospital when we know where it is.
  if (lat != null && lon != null) {
    // Nearest *active* hospital from the admin's list (like the backend's assignment).
    const [nearest] = mockActiveHospitals()
      .map((h) => ({ ...h, distance: distanceKm([lat, lon], [h.latitude!, h.longitude!]) }))
      .sort((a, b) => a.distance - b.distance);
    if (nearest) {
      incident.hospital_status = "NOTIFIED";
      incident.selected_hospital = nearest.name;
      incident.hospital = {
        id: nearest.id,
        name: nearest.name,
        address: nearest.address,
        latitude: nearest.latitude!,
        longitude: nearest.longitude!,
        distance_km: Math.round(nearest.distance * 100) / 100,
      };
      incident.timeline!.push(
        { time: now, event: `Incident assigned to ${nearest.name}`, actor: "System", code: "HOSPITAL_ASSIGNED" },
        { time: now, event: "Nearest active hospital notified", actor: "System", code: "HOSPITAL_NOTIFIED" },
      );
    }
  }
  all[id] = incident;
  save(all);
  return incident;
}

export async function mockListIncidents(): Promise<Incident[]> {
  await delay(150);
  return Object.values(load()).sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function mockGetIncident(id: string): Promise<Incident> {
  await delay(150);
  return mustGet(load(), id);
}

function describe(field: keyof ResponseUpdate, value: string, inc: Incident): string | null {
  switch (field) {
    case "police_status":
      return { DISPATCHED: "Police dispatched", ARRIVED: "Police arrived at scene", PENDING: "Police response reset" }[value] ?? null;
    case "ambulance_status":
      return (
        {
          REQUESTED: "Ambulance requested",
          DISPATCHED: `${inc.selected_ambulance ?? "Ambulance"} dispatched`,
          EN_ROUTE: "Ambulance en route",
          ARRIVED: "Ambulance arrived at scene",
        }[value] ?? null
      );
    case "hospital_status":
      return (
        {
          NOTIFIED: `${inc.selected_hospital ?? "Hospital"} notified`,
          ACCEPTED: `${inc.selected_hospital ?? "Hospital"} accepted patient`,
          NOT_REQUIRED: "Hospital declined — unable to receive patient",
        }[value] ?? null
      );
    case "traffic_status":
      return (
        {
          BLOCKED: "Road blockage confirmed",
          DIVERSION_INITIATED: "Traffic diversion initiated",
          NORMAL: "Road cleared — traffic normal",
        }[value] ?? null
      );
    default:
      return null;
  }
}

function apply(inc: Incident, patch: ResponseUpdate, actor: string) {
  const now = new Date().toISOString();
  // Selections first so event text can name the unit/hospital.
  if (patch.selected_ambulance !== undefined) inc.selected_ambulance = patch.selected_ambulance;
  if (patch.selected_hospital !== undefined) inc.selected_hospital = patch.selected_hospital;
  const fields = ["police_status", "ambulance_status", "hospital_status", "traffic_status"] as const;
  let changed = false;
  for (const f of fields) {
    const v = patch[f];
    if (!v || v === inc[f]) continue;
    inc[f] = v;
    changed = true;
    const text = describe(f, v, inc);
    if (text) inc.timeline!.push({ time: now, event: text, actor });
  }
  if (changed) {
    inc.updated_at = now;
    if (inc.status === "REPORTED" || inc.status === "CONFIRMED") inc.status = "RESPONDING";
  }
}

export async function mockUpdateResponse(id: string, patch: ResponseUpdate, actor = "Control room"): Promise<Incident> {
  await delay(250);
  const all = load();
  const inc = mustGet(all, id);
  if (inc.status === "RESOLVED") throw new Error(`${id} is already resolved`);
  apply(inc, patch, actor);
  save(all);
  return inc;
}

/** Keyword parse of an officer's spoken update — the real parsing is the AI pipeline's job. */
export function parseVoiceUpdate(transcript: string): ResponseUpdate {
  const out: ResponseUpdate = {};
  for (const raw of transcript.toLowerCase().split(/[.;!\n]+|,\s*(?:and\s+)?|\band\b/)) {
    const s = raw.trim();
    if (!s) continue;
    if (/(police|officer|unit|patrol)/.test(s)) {
      if (/(arriv|reached|on scene|at (the )?scene|ethi)/.test(s)) out.police_status = "ARRIVED";
      else if (/(dispatch|sent|on the way|moving|responding)/.test(s)) out.police_status = "DISPATCHED";
    }
    if (/ambulance/.test(s)) {
      if (/(arriv|reached|on scene|at (the )?scene|ethi)/.test(s)) out.ambulance_status = "ARRIVED";
      else if (/(en ?route|on the way|coming|varunnu)/.test(s)) out.ambulance_status = "EN_ROUTE";
      else if (/(dispatch|sent)/.test(s)) out.ambulance_status = "DISPATCHED";
      else if (/request/.test(s)) out.ambulance_status = "REQUESTED";
    }
    if (/hospital/.test(s)) {
      const named = FACILITIES.find((f) => f.type === "hospital" && s.includes(f.name.toLowerCase()));
      if (named) out.selected_hospital = named.name;
      if (/(accept|ready|confirm)/.test(s)) out.hospital_status = "ACCEPTED";
      else if (/(notif|inform|alert|called)/.test(s)) out.hospital_status = "NOTIFIED";
    }
    if (/(traffic|road|diver)/.test(s)) {
      if (/(clear|normal|open|resum)/.test(s)) out.traffic_status = "NORMAL";
      else if (/(divert|diversion)/.test(s)) out.traffic_status = "DIVERSION_INITIATED";
    }
  }
  return out;
}

export async function mockVoiceUpdate(id: string, transcript: string): Promise<VoiceUpdateResult> {
  await delay(600);
  const all = load();
  const inc = mustGet(all, id);
  if (inc.status === "RESOLVED") throw new Error(`${id} is already resolved`);
  // Police can't set hospital/ambulance (the assigned hospital does) — same as the backend.
  const { police_status, traffic_status } = parseVoiceUpdate(transcript);
  const applied: ResponseUpdate = Object.fromEntries(
    Object.entries({ police_status, traffic_status }).filter(([, v]) => v !== undefined),
  );
  inc.timeline!.push({ time: new Date().toISOString(), event: `Voice update: “${transcript.trim()}”`, actor: "Officer (voice)" });
  apply(inc, applied, "Officer (voice)");
  save(all);
  return { applied, incident: inc };
}

// ---- Hospital desk (mirrors backend/app/routes/hospital.py) -------------------------

export type AmbulanceAction = "request" | "dispatch" | "en-route" | "arrived";

const AMBULANCE_STEPS: Record<AmbulanceAction, [string[], string, string]> = {
  request: [["NOT_REQUIRED"], "REQUESTED", "Ambulance requested"],
  dispatch: [["REQUESTED"], "DISPATCHED", "Ambulance dispatched"],
  "en-route": [["DISPATCHED"], "EN_ROUTE", "Ambulance en route"],
  arrived: [["EN_ROUTE"], "ARRIVED", "Ambulance arrived at scene"],
};

/** Only incidents assigned to this hospital — like GET /api/hospital/incidents. */
export async function mockHospitalIncidents(hospital: string): Promise<Incident[]> {
  return (await mockListIncidents()).filter((i) => i.selected_hospital === hospital);
}

export async function mockHospitalIncident(id: string, hospital: string): Promise<Incident> {
  const inc = await mockGetIncident(id);
  if (inc.selected_hospital !== hospital) throw new Error("Incident not found");
  return inc;
}

function transition(id: string, hospital: string, field: "hospital_status" | "ambulance_status", from: string[], to: string, event: string) {
  const all = load();
  const inc = mustGet(all, id);
  if (inc.selected_hospital !== hospital) throw new Error("Incident not found");
  const current = String(inc[field]);
  if (current === to) return inc;
  if (!from.includes(current)) throw new Error(`Cannot change ${field} from ${current} to ${to}`);
  const now = new Date().toISOString();
  inc[field] = to;
  inc.updated_at = now;
  inc.timeline!.push({ time: now, event, actor: hospital });
  save(all);
  return inc;
}

export async function mockHospitalDecision(id: string, hospital: string, accept: boolean): Promise<Incident> {
  await delay(250);
  return accept
    ? transition(id, hospital, "hospital_status", ["NOTIFIED"], "ACCEPTED", `${hospital} accepted patient`)
    : transition(id, hospital, "hospital_status", ["NOTIFIED"], "DECLINED", `${hospital} declined — unable to receive patient`);
}

export async function mockAmbulanceAction(id: string, hospital: string, action: AmbulanceAction, unit?: string): Promise<Incident> {
  await delay(250);
  const inc = await mockHospitalIncident(id, hospital);
  if (inc.hospital_status !== "ACCEPTED") throw new Error("Hospital must accept the incident before ambulance response");
  const [from, to, text] = AMBULANCE_STEPS[action];
  const updated = transition(id, hospital, "ambulance_status", from, to, action === "dispatch" && unit ? `${unit} dispatched` : text);
  if (action === "dispatch" && unit) {
    const all = load();
    all[id].selected_ambulance = unit;
    save(all);
    updated.selected_ambulance = unit;
  }
  return updated;
}

export async function mockResolve(id: string): Promise<Incident> {
  await delay(300);
  const all = load();
  const inc = mustGet(all, id);
  const now = new Date().toISOString();
  inc.status = "RESOLVED";
  inc.updated_at = now;
  inc.timeline!.push({ time: now, event: "Incident resolved", actor: "Control room" });
  save(all);
  return inc;
}

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
