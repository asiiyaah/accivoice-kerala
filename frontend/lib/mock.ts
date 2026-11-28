/**
 * Mock backend used while the real API is being built (NEXT_PUBLIC_USE_MOCK=true).
 * Keyword-based extraction only — the real AI extraction lives in the backend.
 */
import type {
  AccidentAnalysis,
  CreateIncidentRequest,
  Incident,
  Priority,
  TimelineEvent,
} from "@/types/incident";

const PLACES = [
  "Kakkanad Junction",
  "Kalamassery",
  "Edappally",
  "Vyttila",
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

const INJURY = ["injur", "hurt", "bleed", "blood", "chora", "parikk", "പരിക്ക", "ചോര"];
const NO_INJURY = ["no injur", "not injured", "nobody injured", "no one injured", "parikk illa", "പരിക്കില്ല"];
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

  const critical = includesAny(text + " " + fix, CRITICAL);
  const priority: Priority = critical ? "CRITICAL" : injury || blocked ? "HIGH" : "MEDIUM";

  return {
    transcript: transcript.trim(),
    location,
    vehicles,
    injury_reported: injury,
    road_blocked: blocked,
    priority,
  };
}

// ---- Incidents (persisted in localStorage so the status page survives refresh) ----

const STORE_KEY = "accivoice.mock.incidents";

function load(): Record<string, Incident> {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY) ?? "{}");
  } catch {
    return {};
  }
}

function save(all: Record<string, Incident>) {
  localStorage.setItem(STORE_KEY, JSON.stringify(all));
}

export async function mockCreateIncident(body: CreateIncidentRequest): Promise<Incident> {
  await delay(700);
  const all = load();
  const id = `ACC-${1024 + Object.keys(all).length}`;
  const now = new Date().toISOString();
  const incident: Incident = {
    id,
    transcript: body.transcript,
    location: body.location ?? "Unknown location",
    vehicles: body.vehicles,
    injury_reported: body.injury_reported,
    road_blocked: body.road_blocked,
    priority: body.priority,
    status: "REPORTED",
    police_status: "PENDING",
    ambulance_status: body.injury_reported ? "REQUESTED" : "NOT_REQUIRED",
    hospital_status: "NOT_REQUIRED",
    traffic_status: body.road_blocked ? "PENDING" : "NOT_REQUIRED",
    selected_hospital: null,
    selected_ambulance: null,
    timeline: [
      { time: now, event: "🚨 Accident reported" },
      { time: now, event: "✅ Witness confirmed report" },
    ],
    created_at: now,
    updated_at: now,
  };
  all[id] = incident;
  save(all);
  return incident;
}

/**
 * Simulates the response team acting on the incident over time, so the
 * status screen visibly progresses during a demo (one step every ~8s).
 */
export async function mockGetIncident(id: string): Promise<Incident> {
  await delay(300);
  const base = load()[id];
  if (!base) throw new Error(`Incident ${id} not found`);

  const start = new Date(base.created_at).getTime();
  const elapsed = (Date.now() - start) / 1000;
  const inc: Incident = { ...base, timeline: [...(base.timeline ?? [])] };
  const at = (s: number) => new Date(start + s * 1000).toISOString();
  const step = (s: number, event: string, apply: () => void) => {
    if (elapsed < s) return;
    apply();
    inc.timeline!.push({ time: at(s), event } satisfies TimelineEvent);
    inc.updated_at = at(s);
  };

  step(8, "👮 Police dispatched", () => {
    inc.police_status = "DISPATCHED";
    inc.status = "IN_PROGRESS";
  });
  if (inc.injury_reported) {
    step(14, "🚑 Ambulance dispatched", () => {
      inc.ambulance_status = "DISPATCHED";
      inc.selected_ambulance = "Ambulance Unit 1";
    });
    step(20, "🏥 City Hospital notified", () => {
      inc.hospital_status = "NOTIFIED";
      inc.selected_hospital = "City Hospital";
    });
    step(26, "🚑 Ambulance en route", () => (inc.ambulance_status = "EN_ROUTE"));
  }
  if (inc.road_blocked) {
    step(30, "🚧 Traffic diversion initiated", () => (inc.traffic_status = "DIVERSION_INITIATED"));
  }
  if (inc.injury_reported) {
    step(44, "🚑 Ambulance arrived", () => (inc.ambulance_status = "ARRIVED"));
  }
  step(50, "👮 Police arrived", () => (inc.police_status = "ARRIVED"));

  return inc;
}

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
