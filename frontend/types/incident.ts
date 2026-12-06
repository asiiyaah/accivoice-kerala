export type Priority = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";

export type IncidentStatus = "REPORTED" | "CONFIRMED" | "RESPONDING" | "RESOLVED";

export type PoliceStatus = "PENDING" | "DISPATCHED" | "ARRIVED";

export type AmbulanceStatus =
  | "NOT_REQUIRED"
  | "REQUESTED"
  | "DISPATCHED"
  | "EN_ROUTE"
  | "ARRIVED"
  | "TRANSPORTING"
  | "AT_HOSPITAL";

export type HospitalStatus = "PENDING" | "NOT_REQUIRED" | "NOTIFIED" | "ACCEPTED" | "DECLINED" | "WITHDRAWN";
/** Police-first flow: police verify every report (or reject false / duplicate ones). */
export type VerificationStatus = "PENDING" | "VERIFIED" | "REJECTED";
export type RejectReason = "FALSE_REPORT" | "DUPLICATE" | "OTHER";

export interface AssignedHospital {
  id: number;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  /** Approximate straight-line distance, not driving distance. */
  distance_km: number;
}

/**
 * Backend values are NORMAL | BLOCKED | DIVERSION_INITIATED. The frontend adds
 * NOT_REQUIRED for "no blockage was ever reported" (see normalizeIncident in lib/api).
 */
export type TrafficStatus = "NOT_REQUIRED" | "BLOCKED" | "DIVERSION_INITIATED" | "NORMAL";

/** Output of POST /api/analyze — what the AI understood from the transcript. */
export interface AccidentAnalysis {
  transcript: string;
  location: string | null;
  vehicles: string[];
  injury_reported: boolean;
  road_blocked: boolean;
  priority: Priority;
  /** Facts the witness never mentioned (false here means "unknown", not "no"). */
  missing_fields?: AnalysisField[];
  /** Facts mentioned but unclear ("I think…", "not sure if…"). */
  uncertain_fields?: string[];
}

export type AnalysisField = "location" | "vehicles" | "injury_reported" | "road_blocked";

export interface TimelineEvent {
  time: string; // ISO timestamp
  event: string;
  actor?: string; // e.g. "Witness", "Control room", "Officer (voice)"
  code?: string; // backend event code, e.g. "POLICE_STATUS_UPDATED"
}

/** Restricted status returned only by the guest tracking credential endpoint. */
export interface GuestTrackingProgress {
  incident_id: string;
  location: string;
  priority: Priority;
  status: IncidentStatus | string;
  police_status: PoliceStatus | string;
  ambulance_status: AmbulanceStatus | string;
  hospital_status: HospitalStatus | string;
  traffic_status: TrafficStatus | string;
  verification_status?: VerificationStatus;
  assigned_hospital_name: string | null;
  created_at: string;
  updated_at: string;
  timeline: { timestamp: string; event: string; message: string }[];
}

/** Shared incident object (matches the backend data contract in README). */
export interface Incident {
  id: string;
  transcript: string;

  location: string;
  latitude?: number | null;
  longitude?: number | null;

  vehicles: string[];
  /** Optional reporter supplied detail aligned by vehicle type; may be absent on legacy reports. */
  vehicle_details?: VehicleDetail[];
  injury_reported: boolean;
  road_blocked: boolean;
  priority: Priority;

  status: IncidentStatus | string;

  police_status: PoliceStatus | string;
  ambulance_status: AmbulanceStatus | string;
  hospital_status: HospitalStatus | string;
  traffic_status: TrafficStatus | string;
  verification_status?: VerificationStatus;
  /** Where the pin came from, and the GPS accuracy in metres. */
  location_source?: LocationSource | null;
  location_accuracy_m?: number | null;
  hospital?: AssignedHospital | null;

  selected_hospital?: string | null;
  selected_ambulance?: string | null;

  timeline?: TimelineEvent[];

  reporter_name?: string | null;
  reporter_phone?: string | null;
  reporter_email?: string | null;

  /** Who reported it — police only (for a call-back to verify); never sent to hospitals. */
  witness?: { name: string; phone?: string | null } | null;

  /** Kerala district code where it happened (viewing/reporting only — never routing). */
  district?: string | null;

  created_at: string;
  updated_at: string;

  /** Witness view: the backend's restricted progress (no transcript or contact data). */
  limited?: boolean;
  /** Vehicles/injury/road/transcript came from this device's own report. */
  witnessDetails?: boolean;
  /** Showing the snapshot saved at submission — not live (guest, or not signed in). */
  notLive?: boolean;
}

/** Optional reporter contact details, collected after the witness confirms. */
export interface ReporterContact {
  reporter_name?: string | null;
  reporter_phone?: string | null;
  reporter_email?: string | null;
}

/** Body for POST /api/incidents — a witness-confirmed analysis (+ device location if shared). */
export type CreateIncidentRequest = AccidentAnalysis &
  ReporterContact & {
    latitude?: number | null;
    longitude?: number | null;
    /** GPS = the witness's phone; PLACE = centre of the place they named. */
    location_source?: LocationSource | null;
    location_accuracy_m?: number | null;
    vehicle_details?: VehicleDetail[];
  };

export interface VehicleDetail {
  vehicle_type: string;
  registration_plate?: string | null;
  description?: string | null;
}

export type LocationSource = "GPS" | "PLACE";

/** Body for PATCH /api/incidents/{id}/response — only the fields that change. */
export type ResponseUpdate = Partial<
  Pick<
    Incident,
    | "police_status"
    | "ambulance_status"
    | "hospital_status"
    | "traffic_status"
    | "selected_hospital"
    | "selected_ambulance"
  >
>;

/** Result of POST /api/incidents/{id}/voice-update. */
export interface VoiceUpdateResult {
  applied: ResponseUpdate;
  incident: Incident;
}

export type FacilityType = "hospital" | "ambulance" | "police";

export interface Facility {
  id: string;
  name: string;
  type: FacilityType;
  latitude: number;
  longitude: number;
}

export type NearbyFacility = Facility & { distance: number };
