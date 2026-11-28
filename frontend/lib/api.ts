import type {
  AccidentAnalysis,
  CreateIncidentRequest,
  Incident,
  Priority,
  ResponseUpdate,
  VoiceUpdateResult,
} from "@/types/incident";
import {
  mockAnalyze,
  mockCreateIncident,
  mockGetIncident,
  mockListIncidents,
  mockResolve,
  mockUpdateResponse,
  mockVoiceUpdate,
} from "./mock";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
export const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK !== "false";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Request failed (${res.status}): ${detail || res.statusText}`);
  }
  return res.json() as Promise<T>;
}

/**
 * Build the transcript sent to the AI when the witness corrects something by voice.
 * The original words are kept and the correction is appended, so the AI pipeline
 * can re-extract using both.
 */
export function withCorrection(transcript: string, correction: string): string {
  return `${transcript.trim()}\n\nCorrection from witness: ${correction.trim()}`;
}

export async function analyze(transcript: string): Promise<AccidentAnalysis> {
  if (USE_MOCK) return mockAnalyze(transcript);
  const data = await request<Partial<AccidentAnalysis>>("/api/analyze", {
    method: "POST",
    body: JSON.stringify({ transcript }),
  });
  return normalizeAnalysis(data, transcript);
}

export async function createIncident(body: CreateIncidentRequest): Promise<Incident> {
  if (USE_MOCK) return mockCreateIncident(body);
  return request<Incident>("/api/incidents", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function getIncident(id: string): Promise<Incident> {
  if (USE_MOCK) return mockGetIncident(id);
  return request<Incident>(`/api/incidents/${encodeURIComponent(id)}`);
}

const PRIORITIES: Priority[] = ["CRITICAL", "HIGH", "MEDIUM"];

/** Guard against missing/odd fields so the UI never crashes on partial AI output. */
function normalizeAnalysis(
  data: Partial<AccidentAnalysis>,
  transcript: string,
): AccidentAnalysis {
  const priority = String(data.priority ?? "").toUpperCase() as Priority;
  return {
    transcript: data.transcript ?? transcript,
    location: data.location ?? null,
    vehicles: Array.isArray(data.vehicles) ? data.vehicles : [],
    injury_reported: Boolean(data.injury_reported),
    road_blocked: Boolean(data.road_blocked),
    priority: PRIORITIES.includes(priority) ? priority : "MEDIUM",
  };
}

// ---- Control room ---------------------------------------------------------------

export async function listIncidents(): Promise<Incident[]> {
  if (USE_MOCK) return mockListIncidents();
  return request<Incident[]>("/api/incidents");
}

/** PATCH /api/incidents/{id}/response — set any response status / selected unit. */
export async function updateResponse(id: string, patch: ResponseUpdate): Promise<Incident> {
  if (USE_MOCK) return mockUpdateResponse(id, patch);
  return request<Incident>(`/api/incidents/${encodeURIComponent(id)}/response`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

/** POST /api/incidents/{id}/voice-update — officer speaks, backend extracts and applies. */
export async function voiceUpdate(id: string, transcript: string): Promise<VoiceUpdateResult> {
  if (USE_MOCK) return mockVoiceUpdate(id, transcript);
  const res = await request<VoiceUpdateResult | Incident>(
    `/api/incidents/${encodeURIComponent(id)}/voice-update`,
    { method: "POST", body: JSON.stringify({ transcript }) },
  );
  // Accept either { applied, incident } or a bare incident from the backend.
  return "incident" in res ? res : { applied: {}, incident: res };
}

export async function resolveIncident(id: string): Promise<Incident> {
  if (USE_MOCK) return mockResolve(id);
  return request<Incident>(`/api/incidents/${encodeURIComponent(id)}/resolve`, { method: "POST" });
}
