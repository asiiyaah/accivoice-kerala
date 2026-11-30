"use client";

import { useState } from "react";
import Icon, { type IconName } from "@/components/Icon";
import { STAGES } from "@/components/ServiceTracker";
import { coordsFor } from "@/lib/geo";
import { useNearby } from "@/lib/hooks";
import { statusLabel } from "@/lib/format";
import type { Incident, ResponseUpdate } from "@/types/incident";
import { StatusText, statusTone } from "./ui";

type Act = (patch: ResponseUpdate) => Promise<void>;

const TABS: { key: "police" | "ambulance" | "hospital" | "traffic"; label: string; icon: IconName; field: keyof Incident }[] = [
  { key: "police", label: "Police", icon: "police", field: "police_status" },
  { key: "ambulance", label: "Ambulance", icon: "ambulance", field: "ambulance_status" },
  { key: "hospital", label: "Hospital", icon: "hospital", field: "hospital_status" },
  { key: "traffic", label: "Traffic", icon: "traffic", field: "traffic_status" },
];

export default function ResponsePanels({
  incident,
  act,
  busy,
  onRequestHospital,
}: {
  incident: Incident;
  act: Act;
  busy: boolean;
  /** Police ask for the nearest hospital (no hospital is contacted for no-injury reports). */
  onRequestHospital?: () => void;
}) {
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("police");
  const locked = incident.status === "RESOLVED";
  const point: [number, number] | null =
    incident.latitude != null && incident.longitude != null
      ? [incident.latitude, incident.longitude]
      : coordsFor(incident.location);
  const props = { incident, act, disabled: busy || locked, point, onRequestHospital };

  return (
    <div>
      <div role="tablist" aria-label="Response teams" className="grid grid-cols-2 border-b border-night-line sm:grid-cols-4">
        {TABS.map((t) => {
          const status = String(incident[t.field]);
          const on = tab === t.key;
          return (
            <button
              key={t.key}
              role="tab"
              aria-selected={on}
              onClick={() => setTab(t.key)}
              className={`relative px-3 py-3 text-left transition sm:px-4 sm:py-3.5 ${on ? "bg-white/[0.04]" : "hover:bg-white/[0.02]"}`}
            >
              <span className={`flex items-center gap-2 text-sm font-bold ${on ? "text-white" : "text-white/55"}`}>
                <Icon name={t.icon} className="h-4 w-4" /> {t.label}
              </span>
              <StatusText status={status} className="mt-1" />
              {on && <span className="absolute inset-x-0 bottom-0 h-0.5 bg-signal" />}
            </button>
          );
        })}
      </div>
      <div className="p-5" role="tabpanel">
        {tab === "police" && <PolicePanel {...props} />}
        {tab === "ambulance" && <AmbulancePanel {...props} />}
        {tab === "hospital" && <HospitalPanel {...props} />}
        {tab === "traffic" && <TrafficPanel {...props} />}
        {locked && <p className="mt-4 text-xs text-white/40">Incident resolved — response is read-only.</p>}
      </div>
    </div>
  );
}

type PanelProps = {
  incident: Incident;
  act: Act;
  disabled: boolean;
  point: [number, number] | null;
  onRequestHospital?: () => void;
};

export function Stepper({ stages, status }: { stages: readonly string[]; status: string }) {
  const idx = stages.indexOf(status);
  return (
    <ol className="flex items-center gap-1.5">
      {stages.map((s, i) => {
        const done = idx >= i;
        const current = idx === i;
        return (
          <li key={s} className="flex flex-1 flex-col gap-1.5">
            <span
              className={`h-1.5 rounded-full ${
                done ? (statusTone(status) === "done" ? "bg-emerald-400" : current ? "bg-sky-400" : "bg-sky-400/60") : "bg-white/10"
              }`}
            />
            <span className={`text-[10px] font-bold uppercase tracking-wider ${current ? "text-white" : done ? "text-white/50" : "text-white/25"}`}>
              {statusLabel(s)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function ActionButton({
  children,
  onClick,
  disabled,
  tone = "primary",
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  tone?: "primary" | "ghost";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition disabled:opacity-40 ${
        tone === "primary" ? "bg-white text-night hover:bg-white/90" : "border border-night-line text-white/80 hover:bg-white/5"
      }`}
    >
      {children}
    </button>
  );
}

export function Note({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl bg-white/[0.03] p-3 text-xs leading-relaxed text-white/55">{children}</p>;
}

export const eta = (km: number) => `${Math.max(3, Math.round((km / 35) * 60 + 2))} min`;

function PolicePanel({ incident, act, disabled, point }: PanelProps) {
  const s = incident.police_status;
  const station = useNearby(point, "police", 1)?.[0] ?? null;
  return (
    <div className="space-y-5">
      <Stepper stages={STAGES.police} status={s} />
      {station && (
        <div className="flex items-center justify-between rounded-xl border border-night-line p-3 text-sm">
          <span>
            <span className="block text-[11px] text-white/45">Nearest station (simulated)</span>
            <span className="font-semibold">{station.name}</span>
          </span>
          <span className="text-right font-mono text-xs text-white/60">
            {station.distance.toFixed(1)} km
            <br />~{eta(station.distance)}
          </span>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {s === "PENDING" && (
          <ActionButton disabled={disabled} onClick={() => act({ police_status: "DISPATCHED" })}>
            Dispatch police
          </ActionButton>
        )}
        {s === "DISPATCHED" && (
          <ActionButton disabled={disabled} onClick={() => act({ police_status: "ARRIVED" })}>
            Mark arrived at scene
          </ActionButton>
        )}
        {s === "ARRIVED" && <Note>Police are on scene.</Note>}
      </div>
    </div>
  );
}

// Hospital and ambulance belong to the assigned hospital (the backend rejects police
// changes with 403), so these two tabs are read-only for police.

function AmbulancePanel({ incident }: PanelProps) {
  const s = incident.ambulance_status;
  return (
    <div className="space-y-5">
      {s !== "NOT_REQUIRED" && <Stepper stages={STAGES.ambulance} status={s} />}
      {incident.selected_ambulance && (
        <p className="text-sm">
          <span className="text-white/45">Unit:</span> <b>{incident.selected_ambulance}</b>
        </p>
      )}
      <Note>
        {s === "AT_HOSPITAL"
          ? <>Patient handed over at <b className="text-white">{incident.selected_hospital ?? "the hospital"}</b>. The ambulance is free.</>
          : s === "TRANSPORTING"
          ? <>Patient on board, on the way to <b className="text-white">{incident.selected_hospital ?? "the hospital"}</b>.</>
          : s === "ARRIVED"
          ? "Ambulance is on scene, treating the patient before the trip to hospital."
          : incident.hospital_status === "ACCEPTED"
            ? <>Requested and dispatched by <b className="text-white">{incident.selected_hospital ?? "the hospital"}</b>.</>
            : incident.hospital_status === "DECLINED"
              ? "No ambulance yet — the assigned hospital declined."
              : "The assigned hospital requests and dispatches the ambulance once it accepts the patient."}
      </Note>
    </div>
  );
}

function HospitalPanel({ incident, disabled, onRequestHospital }: PanelProps) {
  const s = String(incident.hospital_status);
  const unverified = incident.verification_status === "PENDING";
  if (s === "WITHDRAWN")
    return <Note>The hospital pre-alert was withdrawn when this report was rejected.</Note>;
  if (s === "NOT_REQUIRED" && !incident.selected_hospital && !incident.hospital)
    return (
      <div className="space-y-4">
        <Note>
          <b className="text-white">No hospital contacted</b> — the witness reported no injury. If someone is hurt, ask
          the nearest hospital to take over (this also marks the report verified).
        </Note>
        {onRequestHospital && (
          <ActionButton disabled={disabled} onClick={onRequestHospital}>
            <Icon name="hospital" className="h-4 w-4" /> Request nearest hospital
          </ActionButton>
        )}
      </div>
    );
  const name = incident.selected_hospital ?? incident.hospital?.name;
  const reassignmentPending = incident.timeline?.some(
    (event) => event.code === "HOSPITAL_REASSIGNMENT_PENDING",
  );
  return (
    <div className="space-y-5">
      {s === "DECLINED" ? (
        <p className="rounded-xl border border-signal/40 bg-signal/10 p-3 text-sm text-red-200">
          <b>The assigned hospital declined this patient.</b> Automatic reassignment isn&apos;t available yet — contact
          another hospital directly.
        </p>
      ) : (
        <Stepper stages={STAGES.hospital} status={["NOT_REQUIRED", "PENDING"].includes(s) ? "PENDING" : s} />
      )}
      <p className="text-sm">
        <span className="text-white/45">Hospital:</span>{" "}
        <b>{name ?? (incident.latitude == null ? "Not assigned — no map position for this report" : "Not assigned")}</b>
        {incident.hospital?.distance_km != null && (
          <span className="text-white/45"> · ~{incident.hospital.distance_km.toFixed(1)} km</span>
        )}
      </p>
      <Note>
        {reassignmentPending
          ? "No other active hospital was available after the decline. Follow up with another hospital manually."
          : s === "NOTIFIED" && unverified
          ? "Pre-alerted because an injury was reported, so it can get ready while you verify. Reject the report to withdraw it."
          : s === "NOTIFIED"
          ? "Assigned as the nearest active hospital. Waiting for it to accept or decline."
          : s === "ACCEPTED"
            ? "The hospital has accepted this patient and is coordinating the ambulance."
            : s === "DECLINED"
              ? "The hospital declined from its desk."
              : "A hospital is assigned automatically when the report has a map position."}
      </Note>
      <Note>
        Shared with hospital: location, vehicles, and <b>injury {incident.injury_reported ? "reported" : "not reported"}</b> by
        the witness. Witness contact details are not shared.
      </Note>
    </div>
  );
}

function TrafficPanel({ incident, act, disabled }: PanelProps) {
  const s = incident.traffic_status;
  return (
    <div className="space-y-5">
      {s === "NOT_REQUIRED" ? (
        <>
          <Note>The witness did not report a road blockage.</Note>
          <ActionButton disabled={disabled} onClick={() => act({ traffic_status: "BLOCKED" })}>
            Mark road blocked
          </ActionButton>
        </>
      ) : (
        <>
          <Stepper stages={STAGES.traffic} status={s} />
          <div className="flex gap-2">
            {s === "BLOCKED" && (
              <ActionButton disabled={disabled} onClick={() => act({ traffic_status: "DIVERSION_INITIATED" })}>
                Initiate diversion
              </ActionButton>
            )}
            {s === "DIVERSION_INITIATED" && (
              <ActionButton disabled={disabled} onClick={() => act({ traffic_status: "NORMAL" })}>
                Mark traffic normal
              </ActionButton>
            )}
            {s === "NORMAL" && <Note>Road cleared and traffic is normal.</Note>}
          </div>
        </>
      )}
    </div>
  );
}
