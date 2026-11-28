export type Priority = "CRITICAL" | "HIGH" | "MEDIUM";

export type IncidentStatus = "REPORTED" | "IN_PROGRESS" | "RESOLVED";

export type PoliceStatus = "PENDING" | "DISPATCHED" | "ARRIVED";

export type AmbulanceStatus =
  | "NOT_REQUIRED"
  | "REQUESTED"
  | "DISPATCHED"
  | "EN_ROUTE"
  | "ARRIVED";

export type HospitalStatus = "NOT_REQUIRED" | "NOTIFIED" | "ACCEPTED";

export type TrafficStatus = "NOT_REQUIRED" | "PENDING" | "DIVERSION_INITIATED" | "CLEARED";

/** Output of POST /api/analyze — what the AI understood from the transcript. */
export interface AccidentAnalysis {
  transcript: string;
  location: string | null;
  vehicles: string[];
  injury_reported: boolean;
  road_blocked: boolean;
  priority: Priority;
}

export interface TimelineEvent {
  time: string; // ISO timestamp
  event: string;
}

/** Shared incident object (matches the backend data contract in README). */
export interface Incident {
  id: string;
  transcript: string;

  location: string;
  latitude?: number | null;
  longitude?: number | null;

  vehicles: string[];
  injury_reported: boolean;
  road_blocked: boolean;
  priority: Priority;

  status: IncidentStatus | string;

  police_status: PoliceStatus | string;
  ambulance_status: AmbulanceStatus | string;
  hospital_status: HospitalStatus | string;
  traffic_status: TrafficStatus | string;

  selected_hospital?: string | null;
  selected_ambulance?: string | null;

  timeline?: TimelineEvent[];

  created_at: string;
  updated_at: string;
}

/** Body for POST /api/incidents — a witness-confirmed analysis. */
export type CreateIncidentRequest = AccidentAnalysis;
