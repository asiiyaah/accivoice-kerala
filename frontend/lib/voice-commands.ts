/**
 * Spoken commands for responders (typed by Wispr Flow or the browser mic).
 * Pure functions: they only work out *what was asked* and which steps are valid from the
 * incident's current state, in the right order. Nothing changes until the user confirms.
 * Deliberately not supported by voice: rejecting a report, declining a patient.
 */
import type { Incident } from "@/types/incident";

export type PoliceAction = "verify" | "request-hospital" | "resolve";
export type HospitalStep = "accept" | "request" | "dispatch" | "en-route" | "arrived" | "transporting" | "at-hospital";

export interface PlannedStep<T extends string> {
  step: T;
  label: string;
}
export interface Skipped {
  label: string;
  why: string;
}

/** Split a sentence into clauses: "verify report, dispatch police and start diversion". */
function clauses(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[.;!?\n]+|,\s*(?:and\s+)?|\band\b|\bthen\b/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** "don't dispatch…", "no need to request…", "venda" — a negated clause is ignored. */
const NEGATED = /\b(don'?t|do not|not|no need|never|cancel|venda|vendaa)\b/;

// ---- Police -----------------------------------------------------------------------

const POLICE_INTENTS: [PoliceAction, RegExp, string][] = [
  ["verify", /\b(verif(y|ied)|report (is )?(genuine|true|confirmed)|confirm(ed)? (the )?report)\b/, "Verify report"],
  ["request-hospital", /\b(request|need|notify|call|alert)\b.*\bhospital\b|\bhospital\b.*\b(venam|vendi|request|needed)\b/, "Request nearest hospital"],
  ["resolve", /\b(close|resolve|end)\b.*\b(incident|case|report)\b|\b(incident|case) (is )?(closed|resolved)\b/, "Close incident"],
];

/** Police commands (verify / request hospital / close) that are valid now, in order. */
export function planPoliceActions(text: string, i: Incident): { steps: PlannedStep<PoliceAction>[]; skipped: Skipped[] } {
  const asked = new Set<PoliceAction>();
  for (const c of clauses(text)) {
    if (NEGATED.test(c)) continue;
    for (const [action, re] of POLICE_INTENTS) if (re.test(c)) asked.add(action);
  }
  const steps: PlannedStep<PoliceAction>[] = [];
  const skipped: Skipped[] = [];
  const rejected = i.verification_status === "REJECTED";
  for (const [action, , label] of POLICE_INTENTS) {
    if (!asked.has(action)) continue;
    const why =
      rejected
        ? "this report was rejected"
        : action === "verify" && i.verification_status !== "PENDING"
          ? "already verified"
          : action === "request-hospital" && ["NOTIFIED", "ACCEPTED"].includes(String(i.hospital_status))
            ? "a hospital is already handling it"
            : action === "resolve" && i.status === "RESOLVED"
              ? "already closed"
              : null;
    if (why) skipped.push({ label, why });
    else steps.push({ step: action, label });
  }
  return { steps, skipped };
}

// ---- Hospital ---------------------------------------------------------------------

const HOSPITAL_INTENTS: [HospitalStep, RegExp, string][] = [
  ["accept", /\baccept(ed)?\b|\b(take|taking|receive) (the )?(patient|case)\b|\bsweekari/, "Accept patient"],
  ["request", /\b(request|need|call)\b.*\bambulance\b|\bambulance\b.*\b(venam|vendi|request)\b/, "Request ambulance"],
  ["dispatch", /\b(dispatch|send)\b.*\b(ambulance|unit)\b|\bambulance\b.*\b(dispatch|ayakk)/, "Dispatch nearest ambulance"],
  ["en-route", /\b(en ?route|on the way to (the )?(scene|accident)|left for (the )?scene)\b/, "Ambulance en route"],
  ["arrived", /\b(reached|arrived( at)?|at) (the )?(scene|accident|spot)\b|\bscene(-il| il)? ethi/, "Ambulance at the scene"],
  ["transporting", /\b(patient (is )?on board|on board|picked up (the )?patient|taking (the )?patient)\b/, "Patient on board"],
  ["at-hospital", /\b(patient (is )?(received|here|handed over)|received (the )?patient|handed over|reached (the )?hospital)\b/, "Patient received here"],
];

/** Where each hospital step must start from (hospital accepted first, then the ambulance in order). */
const NEXT_FROM: Record<HospitalStep, (h: string, a: string) => boolean> = {
  accept: (h) => h === "NOTIFIED",
  request: (h, a) => h === "ACCEPTED" && a === "NOT_REQUIRED",
  dispatch: (h, a) => h === "ACCEPTED" && a === "REQUESTED",
  "en-route": (h, a) => h === "ACCEPTED" && a === "DISPATCHED",
  arrived: (h, a) => h === "ACCEPTED" && a === "EN_ROUTE",
  transporting: (h, a) => h === "ACCEPTED" && a === "ARRIVED",
  "at-hospital": (h, a) => h === "ACCEPTED" && a === "TRANSPORTING",
};
const AFTER: Record<HospitalStep, [string | null, string | null]> = {
  accept: ["ACCEPTED", null],
  request: [null, "REQUESTED"],
  dispatch: [null, "DISPATCHED"],
  "en-route": [null, "EN_ROUTE"],
  arrived: [null, "ARRIVED"],
  transporting: [null, "TRANSPORTING"],
  "at-hospital": [null, "AT_HOSPITAL"],
};

/** Hospital steps asked for that can run now, in order (each one making the next possible). */
export function planHospitalSteps(text: string, i: Incident): { steps: PlannedStep<HospitalStep>[]; skipped: Skipped[] } {
  const asked = new Set<HospitalStep>();
  for (const c of clauses(text)) {
    if (NEGATED.test(c)) continue;
    // "patient received" must not also read as "accept" (receive the patient = handover here).
    for (const [step, re] of HOSPITAL_INTENTS) if (re.test(c)) asked.add(step);
    if (asked.has("at-hospital") && /received|handed over/.test(c)) asked.delete("accept");
  }
  // "Dispatch the nearest ambulance" implies requesting one first (shown openly in the preview).
  const impliedRequest = asked.has("dispatch") && !asked.has("request") && String(i.ambulance_status) === "NOT_REQUIRED";
  if (impliedRequest) asked.add("request");
  let h = String(i.hospital_status);
  let a = String(i.ambulance_status);
  const steps: PlannedStep<HospitalStep>[] = [];
  const skipped: Skipped[] = [];
  const closed = i.status === "RESOLVED" || h === "WITHDRAWN" || i.verification_status === "REJECTED";
  for (const [step, , label] of HOSPITAL_INTENTS) {
    if (!asked.has(step)) continue;
    if (closed) {
      skipped.push({ label, why: "this incident is closed" });
      continue;
    }
    if (!NEXT_FROM[step](h, a)) {
      const done = step === "accept" ? h === "ACCEPTED" : order(a) >= order(AFTER[step][1]!);
      skipped.push({ label, why: done ? "already done" : "not possible yet — an earlier step is missing" });
      continue;
    }
    steps.push({ step, label: step === "request" && impliedRequest ? "Request ambulance (needed to dispatch)" : label });
    h = AFTER[step][0] ?? h;
    a = AFTER[step][1] ?? a;
  }
  return { steps, skipped };
}

const AMBULANCE_ORDER = ["NOT_REQUIRED", "REQUESTED", "DISPATCHED", "EN_ROUTE", "ARRIVED", "TRANSPORTING", "AT_HOSPITAL"];
const order = (s: string | null) => AMBULANCE_ORDER.indexOf(String(s));
