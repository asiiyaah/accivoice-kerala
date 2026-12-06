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
  RejectReason,
} from "@/types/incident";
import { mockActiveHospitals } from "./admin";
import { districtFor, districtName } from "./districts";
import { FACILITIES, HOSPITAL_DETAILS, MALAYALAM_PLACES, PLACES as GEO_PLACES, coordsFor, distanceKm } from "./geo";

const PLACES = Object.keys(GEO_PLACES);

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
    const match = key.length <= 2 ? lower.match(new RegExp(`\\b${place.toLowerCase()}\\b`)) : lower.match(new RegExp(`\\b${key}`));
    const idx = match?.index ?? -1;
    if (idx === -1) continue;
    const before = lower.slice(Math.max(0, idx - 6), idx);
    const after = lower.slice(idx + key.length, idx + key.length + 12);
    const negated = /not\s*$/.test(before) || /^\S*\s+alla/.test(after);
    found.push({ place, negated, idx });
  }
  for (const [alias, place] of MALAYALAM_PLACES) {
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

const STORE_KEY = "accivoice.mock.incidents.v5";

function load(): Record<string, Incident> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return advanceAmbulances(withDistricts(JSON.parse(raw)));
  } catch {
    /* fall through to seed */
  }
  const seeded = withDistricts(seed());
  save(seeded);
  return seeded;
}

// ---- Simulated ambulance crew ----------------------------------------------------
// The hospital decides (request, dispatch a unit); after that the crew's own updates
// arrive by themselves, like GPS/crew reports would. Demo only — live mode keeps the
// manual "Mark en route / arrived" buttons.
export const AMBULANCE_SIM = { enRouteAfterMs: 6_000, arrivedAfterMs: 20_000, transportAfterMs: 15_000, handoverAfterMs: 25_000 };

type WithAmbulanceClock = Incident & { ambulance_changed_at?: string };

function advanceAmbulances(all: Record<string, Incident>): Record<string, Incident> {
  let changed = false;
  for (const raw of Object.values(all)) {
    const inc = raw as WithAmbulanceClock;
    if (!inc.ambulance_changed_at || inc.status === "RESOLVED") continue;
    const step =
      inc.ambulance_status === "DISPATCHED"
        ? { after: AMBULANCE_SIM.enRouteAfterMs, to: "EN_ROUTE", event: "Ambulance en route" }
        : inc.ambulance_status === "EN_ROUTE"
          ? { after: AMBULANCE_SIM.arrivedAfterMs, to: "ARRIVED", event: "Ambulance arrived at scene" }
          : inc.ambulance_status === "ARRIVED"
            ? { after: AMBULANCE_SIM.transportAfterMs, to: "TRANSPORTING", event: "Patient is being taken to hospital" }
            : inc.ambulance_status === "TRANSPORTING"
              ? { after: AMBULANCE_SIM.handoverAfterMs, to: "AT_HOSPITAL", event: "Patient handed over at the hospital" }
          : null;
    if (!step) continue;
    const due = Date.parse(inc.ambulance_changed_at) + step.after;
    if (Date.now() < due) continue;
    const at = new Date(due).toISOString();
    inc.ambulance_status = step.to;
    inc.ambulance_changed_at = at;
    inc.updated_at = at;
    inc.timeline!.push({ time: at, event: step.event, actor: inc.selected_ambulance ?? "Ambulance crew" });
    changed = true;
  }
  if (changed) save(all);
  return changed ? advanceAmbulances(all) : all;
}

/** Like the backend: an incident's district comes from where it happened. */
function withDistricts(all: Record<string, Incident>): Record<string, Incident> {
  for (const inc of Object.values(all)) {
    if (inc.district === undefined) inc.district = districtFor(inc.latitude, inc.longitude);
    // Reports from before the police-first flow were already handled.
    if (inc.verification_status === undefined) inc.verification_status = "VERIFIED";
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

function assignedHospital(name: string | null | undefined, lat: number | null, lon: number | null) {
  if (!name || lat == null || lon == null) return null;
  const f = FACILITIES.find((item) => item.type === "hospital" && item.name === name);
  if (!f) return null;
  const district = districtFor(f.latitude, f.longitude);
  return {
    id: Number(f.id.replace(/\D/g, "")) || 1,
    name: f.name,
    address: HOSPITAL_DETAILS[f.name]?.address ?? (district ? `${districtName(district)}, Kerala` : "Kerala"),
    latitude: f.latitude,
    longitude: f.longitude,
    distance_km: Math.round(distanceKm([lat, lon], [f.latitude, f.longitude]) * 100) / 100,
  };
}

/** Realistic Kerala demo incidents spanning reporting, dispatch, hospital acceptance, and resolution. */
function seed(): Record<string, Incident> {
  const ev = (min: number, event: string, actor: string, code?: string) => ({
    time: ago(min),
    event,
    actor,
    ...(code ? { code } : {}),
  });

  const make = (
    id: string,
    loc: string,
    min: number,
    extra: Partial<Incident> & { events?: { time: string; event: string; actor: string; code?: string }[] },
  ): Incident => {
    const [fallbackLat, fallbackLon] = coordsFor(loc) ?? [null, null];
    const lat = extra.latitude ?? fallbackLat;
    const lon = extra.longitude ?? fallbackLon;
    const { events = [], ...rest } = extra;
    const timeline = [
      ev(min, "Accident reported", "Witness", "ACCIDENT_REPORTED"),
      ev(min, "Witness confirmed details", "Witness"),
      ...events,
    ];
    const latest = timeline[timeline.length - 1]?.time ?? ago(min);
    const hospital =
      rest.hospital !== undefined ? rest.hospital : assignedHospital(rest.selected_hospital, lat, lon);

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
      traffic_status: "NORMAL",
      selected_hospital: null,
      selected_ambulance: null,
      hospital,
      created_at: ago(min),
      updated_at: latest,
      timeline,
      ...rest,
    };
  };

  const list: Incident[] = [
    // 1. Newly reported incident waiting for police (Edappally)
    make("ACC-1023", "Edappally Toll Junction", 4, {
      verification_status: "PENDING",
      reporter_name: "Anjali Menon",
      reporter_phone: "+919847000123",
      latitude: 10.0261,
      longitude: 76.3086,
      transcript: "Edappally toll junction-il car-um bike-um thammil idichu. Bike rider-kku kaalinu parikk und, traffic block aavunnu.",
      vehicles: ["car", "bike"],
      injury_reported: true,
      road_blocked: true,
      priority: "HIGH",
      status: "REPORTED",
      police_status: "PENDING",
      hospital_status: "NOTIFIED",
      selected_hospital: "Medical College Hospital",
      traffic_status: "BLOCKED",
      events: [
        ev(4, "Incident assigned to Medical College Hospital", "System", "HOSPITAL_ASSIGNED"),
        ev(4, "Medical College Hospital notified", "Control room", "HOSPITAL_NOTIFIED"),
      ],
    }),

    // 2. Serious bike/car collision with injuries & blocked road; hospital notified (Kakkanad)
    make("ACC-1022", "Kakkanad Junction", 12, {
      transcript: "Kakkanad junction-il speed-il vanna car bike-ine idichu. Bike rider unconscious aanu, road muzhuvan block aanu.",
      vehicles: ["car", "bike"],
      injury_reported: true,
      road_blocked: true,
      priority: "CRITICAL",
      status: "CONFIRMED",
      police_status: "DISPATCHED",
      hospital_status: "NOTIFIED",
      selected_hospital: "City Hospital",
      traffic_status: "BLOCKED",
      events: [
        ev(11, "Incident assigned to City Hospital", "System", "HOSPITAL_ASSIGNED"),
        ev(11, "City Hospital notified", "Control room", "HOSPITAL_NOTIFIED"),
        ev(9, "Police dispatched", "Control room", "POLICE_STATUS_UPDATED"),
        ev(8, "Road blockage confirmed", "Control room", "TRAFFIC_STATUS_UPDATED"),
      ],
    }),

    // 3. Newly reported incident waiting for police (Kollam)
    make("ACC-1013", "Kollam Chinnakada", 18, {
      latitude: 8.8878,
      longitude: 76.5913,
      transcript: "Kollam Chinnakada junction-il private bus-um bike-um idichu. Bike rider-kku parikk und, traffic jam aanu.",
      vehicles: ["bus", "bike"],
      injury_reported: true,
      road_blocked: true,
      priority: "HIGH",
      status: "REPORTED",
      police_status: "PENDING",
      hospital_status: "NOTIFIED",
      selected_hospital: "Kollam District Hospital",
      traffic_status: "BLOCKED",
      events: [
        ev(18, "Incident assigned to Kollam District Hospital", "System", "HOSPITAL_ASSIGNED"),
        ev(18, "Kollam District Hospital notified", "Control room", "HOSPITAL_NOTIFIED"),
      ],
    }),

    // 4. Accident where hospital accepted & ambulance requested (Infopark)
    make("ACC-1021", "Infopark", 23, {
      transcript: "Infopark phase 1 gate-inte munnil car-um scooter-um idichu. Scooter yathrakkaranu thalaikku parikk und.",
      vehicles: ["car", "scooter"],
      injury_reported: true,
      road_blocked: false,
      priority: "CRITICAL",
      status: "RESPONDING",
      police_status: "ARRIVED",
      hospital_status: "ACCEPTED",
      selected_hospital: "City Hospital",
      ambulance_status: "REQUESTED",
      traffic_status: "NORMAL",
      events: [
        ev(22, "Incident assigned to City Hospital", "System", "HOSPITAL_ASSIGNED"),
        ev(22, "City Hospital notified", "Control room", "HOSPITAL_NOTIFIED"),
        ev(20, "Police dispatched", "Control room", "POLICE_STATUS_UPDATED"),
        ev(15, "City Hospital accepted patient", "City Hospital", "HOSPITAL_ACCEPTED"),
        ev(13, "Police arrived at scene", "Police", "POLICE_STATUS_UPDATED"),
        ev(11, "Ambulance requested", "City Hospital", "AMBULANCE_REQUESTED"),
      ],
    }),

    // 5. Multi-vehicle collision with ambulance en route & traffic diversion (Kochi / Ernakulam)
    make("ACC-1020", "MG Road, Kochi", 38, {
      latitude: 9.9719,
      longitude: 76.284,
      transcript: "MG Road Jos Junction-il moonnu car-um oru auto-um koodi idichu. Randu perkku parikk und, valiya block aanu.",
      vehicles: ["car", "auto"],
      injury_reported: true,
      road_blocked: true,
      priority: "CRITICAL",
      status: "RESPONDING",
      police_status: "ARRIVED",
      hospital_status: "ACCEPTED",
      selected_hospital: "General Hospital",
      ambulance_status: "EN_ROUTE",
      selected_ambulance: "Ambulance Unit 3",
      traffic_status: "DIVERSION_INITIATED",
      events: [
        ev(37, "Incident assigned to General Hospital", "System", "HOSPITAL_ASSIGNED"),
        ev(37, "General Hospital notified", "Control room", "HOSPITAL_NOTIFIED"),
        ev(35, "Police dispatched", "Control room", "POLICE_STATUS_UPDATED"),
        ev(33, "General Hospital accepted patient", "General Hospital", "HOSPITAL_ACCEPTED"),
        ev(31, "Ambulance requested", "General Hospital", "AMBULANCE_REQUESTED"),
        ev(29, "Ambulance Unit 3 dispatched", "General Hospital", "AMBULANCE_DISPATCHED"),
        ev(26, "Police arrived at scene", "Police", "POLICE_STATUS_UPDATED"),
        ev(24, "Traffic diversion initiated", "Traffic team", "TRAFFIC_STATUS_UPDATED"),
        ev(19, "Ambulance en route", "Ambulance team", "AMBULANCE_EN_ROUTE"),
      ],
    }),

    // 6. Bus/car collision requiring police response & traffic diversion (Thrissur)
    make("ACC-1019", "Thrissur Swaraj Round", 55, {
      latitude: 10.5276,
      longitude: 76.2144,
      transcript: "Thrissur Swaraj Round-il KSRTC bus-um car-um thammil idichu. Aarkkum serious parikk illa pakshe road block aanu.",
      vehicles: ["bus", "car"],
      injury_reported: false,
      road_blocked: true,
      priority: "HIGH",
      status: "RESPONDING",
      police_status: "DISPATCHED",
      hospital_status: "NOT_REQUIRED",
      ambulance_status: "NOT_REQUIRED",
      traffic_status: "DIVERSION_INITIATED",
      events: [
        ev(51, "Police dispatched", "Control room", "POLICE_STATUS_UPDATED"),
        ev(46, "Road blockage confirmed", "Control room", "TRAFFIC_STATUS_UPDATED"),
        ev(42, "Traffic diversion initiated", "Traffic team", "TRAFFIC_STATUS_UPDATED"),
      ],
    }),

    // 7. Hospital declined — reassignment needed (Vyttila)
    make("ACC-1018", "Vyttila", 78, {
      transcript: "Vyttila hub-inte aduthu lorry-um bike-um idichu. Bike rider-kku parikk und, thottadutha hospital ICU full aanu.",
      vehicles: ["lorry", "bike"],
      injury_reported: true,
      road_blocked: true,
      priority: "HIGH",
      status: "RESPONDING",
      police_status: "ARRIVED",
      hospital_status: "DECLINED",
      selected_hospital: "City Hospital",
      ambulance_status: "NOT_REQUIRED",
      traffic_status: "BLOCKED",
      events: [
        ev(77, "Incident assigned to City Hospital", "System", "HOSPITAL_ASSIGNED"),
        ev(77, "City Hospital notified", "Control room", "HOSPITAL_NOTIFIED"),
        ev(74, "Police dispatched", "Control room", "POLICE_STATUS_UPDATED"),
        ev(69, "City Hospital declined — unable to receive patient", "City Hospital", "HOSPITAL_DECLINED"),
        ev(64, "Police arrived at scene", "Police", "POLICE_STATUS_UPDATED"),
      ],
    }),

    // 8. Ambulance has arrived at scene (Thiruvananthapuram)
    make("ACC-1017", "Thiruvananthapuram Kazhakootam", 105, {
      latitude: 8.5686,
      longitude: 76.8731,
      transcript: "Thiruvananthapuram Kazhakootam bypass-il car divider-il idichu. Driver-kku nenjil vedana und, emergency sahayam venam.",
      vehicles: ["car"],
      injury_reported: true,
      road_blocked: false,
      priority: "HIGH",
      status: "RESPONDING",
      police_status: "ARRIVED",
      hospital_status: "ACCEPTED",
      selected_hospital: "Thiruvananthapuram Medical College",
      ambulance_status: "ARRIVED",
      selected_ambulance: "Ambulance Unit 7 (TVM)",
      traffic_status: "NORMAL",
      events: [
        ev(104, "Incident assigned to Thiruvananthapuram Medical College", "System", "HOSPITAL_ASSIGNED"),
        ev(104, "Thiruvananthapuram Medical College notified", "Control room", "HOSPITAL_NOTIFIED"),
        ev(101, "Police dispatched", "Control room", "POLICE_STATUS_UPDATED"),
        ev(98, "Thiruvananthapuram Medical College accepted patient", "Thiruvananthapuram Medical College", "HOSPITAL_ACCEPTED"),
        ev(96, "Ambulance requested", "Thiruvananthapuram Medical College", "AMBULANCE_REQUESTED"),
        ev(94, "Ambulance Unit 7 (TVM) dispatched", "Thiruvananthapuram Medical College", "AMBULANCE_DISPATCHED"),
        ev(90, "Police arrived at scene", "Police", "POLICE_STATUS_UPDATED"),
        ev(87, "Ambulance en route", "Ambulance team", "AMBULANCE_EN_ROUTE"),
        ev(80, "Ambulance arrived at scene", "Ambulance team", "AMBULANCE_ARRIVED"),
      ],
    }),

    // 9. Minor two-wheeler accident with no injury reported (Kozhikode)
    make("ACC-1016", "Kozhikode Mavoor Road", 145, {
      latitude: 11.2588,
      longitude: 75.7885,
      transcript: "Kozhikode Mavoor Road-il randu scooter thammil cheriya thattu. Aarkkum parikk illa, road clear aanu.",
      vehicles: ["scooter"],
      injury_reported: false,
      road_blocked: false,
      priority: "MEDIUM",
      status: "CONFIRMED",
      police_status: "PENDING",
      hospital_status: "PENDING",
      ambulance_status: "NOT_REQUIRED",
      traffic_status: "NORMAL",
      events: [
        ev(142, "Road cleared — traffic normal", "Control room", "TRAFFIC_STATUS_UPDATED"),
      ],
    }),

    // 10. Active case with ambulance dispatched (Palarivattom)
    make("ACC-1015", "Palarivattom", 190, {
      transcript: "Palarivattom flyover-inte aduthu auto-um bike-um idichu. Auto yathrakkaranu kaalinu parikk und.",
      vehicles: ["auto", "bike"],
      injury_reported: true,
      road_blocked: false,
      priority: "MEDIUM",
      status: "RESPONDING",
      police_status: "DISPATCHED",
      hospital_status: "ACCEPTED",
      selected_hospital: "City Hospital",
      ambulance_status: "DISPATCHED",
      selected_ambulance: "Ambulance Unit 2",
      traffic_status: "NORMAL",
      events: [
        ev(188, "Incident assigned to City Hospital", "System", "HOSPITAL_ASSIGNED"),
        ev(188, "City Hospital notified", "Control room", "HOSPITAL_NOTIFIED"),
        ev(184, "Police dispatched", "Control room", "POLICE_STATUS_UPDATED"),
        ev(180, "City Hospital accepted patient", "City Hospital", "HOSPITAL_ACCEPTED"),
        ev(177, "Ambulance requested", "City Hospital", "AMBULANCE_REQUESTED"),
        ev(174, "Ambulance Unit 2 dispatched", "City Hospital", "AMBULANCE_DISPATCHED"),
      ],
    }),

    // 11. Resolved accident from earlier today with full timeline (Aluva)
    make("ACC-1014", "Aluva", 310, {
      transcript: "Aluva bypass-il lorry-um car-um idichu. Driver-kku parikk und, highway block aayi.",
      vehicles: ["lorry", "car"],
      injury_reported: true,
      road_blocked: true,
      priority: "HIGH",
      status: "RESOLVED",
      police_status: "ARRIVED",
      hospital_status: "ACCEPTED",
      selected_hospital: "District Hospital",
      ambulance_status: "ARRIVED",
      selected_ambulance: "Ambulance Unit 4",
      traffic_status: "NORMAL",
      events: [
        ev(308, "Incident assigned to District Hospital", "System", "HOSPITAL_ASSIGNED"),
        ev(308, "District Hospital notified", "Control room", "HOSPITAL_NOTIFIED"),
        ev(305, "Police dispatched", "Control room", "POLICE_STATUS_UPDATED"),
        ev(301, "District Hospital accepted patient", "District Hospital", "HOSPITAL_ACCEPTED"),
        ev(299, "Ambulance requested", "District Hospital", "AMBULANCE_REQUESTED"),
        ev(296, "Ambulance Unit 4 dispatched", "District Hospital", "AMBULANCE_DISPATCHED"),
        ev(290, "Police arrived at scene", "Police", "POLICE_STATUS_UPDATED"),
        ev(286, "Traffic diversion initiated", "Traffic team", "TRAFFIC_STATUS_UPDATED"),
        ev(282, "Ambulance en route", "Ambulance team", "AMBULANCE_EN_ROUTE"),
        ev(272, "Ambulance arrived at scene", "Ambulance team", "AMBULANCE_ARRIVED"),
        ev(255, "Road cleared — traffic normal", "Traffic team", "TRAFFIC_STATUS_UPDATED"),
        ev(240, "Incident resolved", "Control room", "INCIDENT_RESOLVED"),
      ],
    }),

    // 12. Resolved incident from yesterday (Kalamassery / City Hospital)
    make("ACC-1012", "Kalamassery", 1560, {
      transcript: "Kalamassery HMT road-il bike thenni veenu. Rider-kku cheriya parikk und.",
      vehicles: ["bike"],
      injury_reported: true,
      road_blocked: false,
      priority: "MEDIUM",
      status: "RESOLVED",
      police_status: "ARRIVED",
      hospital_status: "ACCEPTED",
      selected_hospital: "City Hospital",
      ambulance_status: "ARRIVED",
      selected_ambulance: "Ambulance Unit 2",
      traffic_status: "NORMAL",
      events: [
        ev(1558, "Incident assigned to City Hospital", "System", "HOSPITAL_ASSIGNED"),
        ev(1558, "City Hospital notified", "Control room", "HOSPITAL_NOTIFIED"),
        ev(1552, "Police dispatched", "Control room", "POLICE_STATUS_UPDATED"),
        ev(1548, "City Hospital accepted patient", "City Hospital", "HOSPITAL_ACCEPTED"),
        ev(1544, "Ambulance requested", "City Hospital", "AMBULANCE_REQUESTED"),
        ev(1540, "Ambulance Unit 2 dispatched", "City Hospital", "AMBULANCE_DISPATCHED"),
        ev(1532, "Police arrived at scene", "Police", "POLICE_STATUS_UPDATED"),
        ev(1520, "Ambulance arrived at scene", "Ambulance team", "AMBULANCE_ARRIVED"),
        ev(1490, "Incident resolved", "Control room", "INCIDENT_RESOLVED"),
      ],
    }),

    // 13. Resolved older incident from 2 days ago (Ernakulam South)
    make("ACC-1011", "Ernakulam South", 2940, {
      latitude: 9.9679,
      longitude: 76.2906,
      transcript: "Ernakulam South railway station road-il car-um auto-um idichu. Aarkkum serious parikk illa, oru lane block aayi.",
      vehicles: ["car", "auto"],
      injury_reported: false,
      road_blocked: true,
      priority: "MEDIUM",
      status: "RESOLVED",
      police_status: "ARRIVED",
      hospital_status: "ACCEPTED",
      selected_hospital: "General Hospital",
      ambulance_status: "ARRIVED",
      selected_ambulance: "Ambulance Unit 3",
      traffic_status: "NORMAL",
      events: [
        ev(2937, "Incident assigned to General Hospital", "System", "HOSPITAL_ASSIGNED"),
        ev(2937, "General Hospital notified", "Control room", "HOSPITAL_NOTIFIED"),
        ev(2932, "Police dispatched", "Control room", "POLICE_STATUS_UPDATED"),
        ev(2925, "General Hospital accepted patient", "General Hospital", "HOSPITAL_ACCEPTED"),
        ev(2920, "Ambulance Unit 3 dispatched", "General Hospital", "AMBULANCE_DISPATCHED"),
        ev(2915, "Police arrived at scene", "Police", "POLICE_STATUS_UPDATED"),
        ev(2905, "Ambulance arrived at scene", "Ambulance team", "AMBULANCE_ARRIVED"),
        ev(2880, "Road cleared — traffic normal", "Traffic team", "TRAFFIC_STATUS_UPDATED"),
        ev(2860, "Incident resolved", "Control room", "INCIDENT_RESOLVED"),
      ],
    }),
  ];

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
    // Same rule as the backend: GPS from the phone (with accuracy) or the centre of a named place.
    location_source: lat == null ? null : body.latitude != null && body.longitude != null ? "GPS" : "PLACE",
    location_accuracy_m: body.latitude != null && body.longitude != null ? (body.location_accuracy_m ?? null) : null,
    vehicles: body.vehicles,
    vehicle_details: body.vehicle_details ?? [],
    injury_reported: body.injury_reported,
    road_blocked: body.road_blocked,
    priority: body.priority,
    reporter_name: body.reporter_name ?? null,
    reporter_phone: body.reporter_phone ?? null,
    reporter_email: body.reporter_email?.trim().toLowerCase() || null,
    status: "REPORTED",
    verification_status: "PENDING",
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
  // Like the backend (police-first): police verify every report; only an injury report
  // pre-alerts the nearest hospital straight away, so medical help never waits.
  if (body.injury_reported && lat != null && lon != null) {
    assignNearestHospital(incident, now, "Hospital pre-alerted — injury reported, police verifying", "System");
  }
  all[id] = incident;
  save(all);
  return incident;
}

function assignNearestHospital(incident: Incident, now: string, notice: string, actor: string): boolean {
  const lat = incident.latitude, lon = incident.longitude;
  if (lat == null || lon == null) return false;
  {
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
        { time: now, event: `Incident assigned to ${nearest.name}`, actor, code: "HOSPITAL_ASSIGNED" },
        { time: now, event: notice, actor, code: "HOSPITAL_NOTIFIED" },
      );
      incident.updated_at = now;
      return true;
    }
  }
  return false;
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
    markVerified(inc, now, "Report verified by police (response started)");
    if (inc.status === "REPORTED" || inc.status === "CONFIRMED") inc.status = "RESPONDING";
  }
}

function markVerified(inc: Incident, now: string, text = "Report verified by police") {
  if (inc.verification_status !== "PENDING") return;
  inc.verification_status = "VERIFIED";
  inc.timeline!.push({ time: now, event: text, actor: "Control room", code: "POLICE_VERIFIED" });
}

function ensureOpen(inc: Incident) {
  if (inc.verification_status === "REJECTED") throw new Error("This report was rejected by police");
}

export async function mockVerify(id: string): Promise<Incident> {
  await delay(250);
  const all = load();
  const inc = mustGet(all, id);
  ensureOpen(inc);
  const now = new Date().toISOString();
  markVerified(inc, now);
  inc.updated_at = now;
  save(all);
  return inc;
}

const REJECT_TEXT: Record<RejectReason, string> = { FALSE_REPORT: "false report", DUPLICATE: "duplicate report", OTHER: "closed" };

export async function mockReject(id: string, reason: RejectReason, note?: string): Promise<Incident> {
  await delay(250);
  const all = load();
  const inc = mustGet(all, id);
  if (inc.verification_status === "REJECTED") return inc;
  if (inc.verification_status === "VERIFIED") throw new Error("A verified report can't be rejected; resolve it instead");
  const now = new Date().toISOString();
  inc.verification_status = "REJECTED";
  const extra = note?.trim() ? ` — ${note.trim()}` : "";
  inc.timeline!.push({ time: now, event: `Report closed by police: ${REJECT_TEXT[reason]}${extra}`, actor: "Control room", code: "REPORT_REJECTED" });
  if (inc.selected_hospital && ["NOTIFIED", "ACCEPTED", "PENDING"].includes(String(inc.hospital_status))) {
    inc.hospital_status = "WITHDRAWN";
    inc.timeline!.push({ time: now, event: "Hospital alert withdrawn by police", actor: "Control room", code: "HOSPITAL_WITHDRAWN" });
  }
  inc.status = "RESOLVED";
  inc.updated_at = now;
  save(all);
  return inc;
}

export async function mockRequestHospital(id: string): Promise<Incident> {
  await delay(300);
  const all = load();
  const inc = mustGet(all, id);
  ensureOpen(inc);
  if (["NOTIFIED", "ACCEPTED"].includes(String(inc.hospital_status))) throw new Error("A hospital is already handling this incident");
  const now = new Date().toISOString();
  markVerified(inc, now);
  if (!assignNearestHospital(inc, now, "Nearest hospital notified at police request", "Control room")) {
    save(all);
    throw new Error("No active hospital with a known location is available");
  }
  save(all);
  return inc;
}

export async function mockUpdateResponse(id: string, patch: ResponseUpdate, actor = "Control room"): Promise<Incident> {
  await delay(250);
  const all = load();
  const inc = mustGet(all, id);
  ensureOpen(inc);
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
  ensureOpen(inc);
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

export type AmbulanceAction = "request" | "dispatch" | "en-route" | "arrived" | "transporting" | "at-hospital";

const AMBULANCE_STEPS: Record<AmbulanceAction, [string[], string, string]> = {
  request: [["NOT_REQUIRED"], "REQUESTED", "Ambulance requested"],
  dispatch: [["REQUESTED"], "DISPATCHED", "Ambulance dispatched"],
  "en-route": [["DISPATCHED"], "EN_ROUTE", "Ambulance en route"],
  arrived: [["EN_ROUTE"], "ARRIVED", "Ambulance arrived at scene"],
  transporting: [["ARRIVED"], "TRANSPORTING", "Patient is being taken to hospital"],
  "at-hospital": [["TRANSPORTING"], "AT_HOSPITAL", "Patient handed over at the hospital"],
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
  if (field === "ambulance_status") (inc as WithAmbulanceClock).ambulance_changed_at = now;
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
  ensureOpen(inc);
  const now = new Date().toISOString();
  markVerified(inc, now);
  inc.status = "RESOLVED";
  inc.updated_at = now;
  // Minor accidents (no injury, road clear) are often closed without sending officers.
  const text = inc.police_status === "PENDING" ? "Incident resolved — closed without police attendance" : "Incident resolved";
  inc.timeline!.push({ time: now, event: text, actor: "Control room", code: "INCIDENT_RESOLVED" });
  save(all);
  return inc;
}

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
