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

export default function ResponsePanels({ incident, act, busy }: { incident: Incident; act: Act; busy: boolean }) {
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("police");
  const locked = incident.status === "RESOLVED";
  const point: [number, number] | null =
    incident.latitude != null && incident.longitude != null
      ? [incident.latitude, incident.longitude]
      : coordsFor(incident.location);
  const props = { incident, act, disabled: busy || locked, point };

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

type PanelProps = { incident: Incident; act: Act; disabled: boolean; point: [number, number] | null };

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
      className={`rounded-xl px-4 py-2.5 text-sm font-bold transition disabled:opacity-40 ${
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

function AmbulancePanel({ incident, act, disabled, point }: PanelProps) {
  const s = incident.ambulance_status;
  const units = useNearby(point, "ambulance", 3) ?? [];
  return (
    <div className="space-y-5">
      {s === "NOT_REQUIRED" ? (
        <>
          <Note>No injury was reported by the witness. Request an ambulance if the situation changes.</Note>
          <ActionButton disabled={disabled} onClick={() => act({ ambulance_status: "REQUESTED" })}>
            Request ambulance
          </ActionButton>
        </>
      ) : (
        <>
          <Stepper stages={STAGES.ambulance} status={s} />
          {s === "REQUESTED" && (
            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/45">Nearest units (simulated)</p>
              {units.map((u, i) => (
                <div key={u.id} className="flex items-center gap-3 rounded-xl border border-night-line p-3 text-sm">
                  <span className="grid h-8 w-8 place-items-center rounded-lg bg-move/20 text-sky-300">
                    <Icon name="ambulance" className="h-4 w-4" />
                  </span>
                  <span className="flex-1">
                    <span className="font-semibold">{u.name}</span>
                    {i === 0 && <span className="ml-2 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">NEAREST</span>}
                    <span className="block font-mono text-xs text-white/50">
                      {u.distance.toFixed(1)} km · ~{eta(u.distance)}
                    </span>
                  </span>
                  <ActionButton
                    disabled={disabled}
                    tone={i === 0 ? "primary" : "ghost"}
                    onClick={() => act({ ambulance_status: "DISPATCHED", selected_ambulance: u.name })}
                  >
                    Dispatch
                  </ActionButton>
                </div>
              ))}
            </div>
          )}
          {incident.selected_ambulance && (
            <p className="text-sm">
              <span className="text-white/45">Assigned:</span> <b>{incident.selected_ambulance}</b>
            </p>
          )}
          <div className="flex gap-2">
            {s === "DISPATCHED" && (
              <ActionButton disabled={disabled} onClick={() => act({ ambulance_status: "EN_ROUTE" })}>
                Mark en route
              </ActionButton>
            )}
            {s === "EN_ROUTE" && (
              <ActionButton disabled={disabled} onClick={() => act({ ambulance_status: "ARRIVED" })}>
                Mark arrived at scene
              </ActionButton>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function HospitalPanel({ incident, act, disabled, point }: PanelProps) {
  const s = incident.hospital_status;
  const pending = s === "NOT_REQUIRED" || s === "PENDING";
  const hospitals = useNearby(point, "hospital", 3) ?? [];
  return (
    <div className="space-y-5">
      <Stepper stages={STAGES.hospital} status={pending ? "PENDING" : s} />
      <Note>
        Shared with hospital: location, vehicles, and <b>injury {incident.injury_reported ? "reported" : "not reported"}</b> by
        the witness. This is a witness report, not a medical assessment.
      </Note>
      {pending && (
        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/45">Nearby hospitals</p>
          {hospitals.map((h, i) => (
            <div key={h.id} className="flex items-center gap-3 rounded-xl border border-night-line p-3 text-sm">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-go/20 text-emerald-300">
                <Icon name="hospital" className="h-4 w-4" />
              </span>
              <span className="flex-1">
                <span className="font-semibold">{h.name}</span>
                <span className="block font-mono text-xs text-white/50">{h.distance.toFixed(1)} km</span>
              </span>
              <ActionButton
                disabled={disabled}
                tone={i === 0 ? "primary" : "ghost"}
                onClick={() => act({ hospital_status: "NOTIFIED", selected_hospital: h.name })}
              >
                Notify
              </ActionButton>
            </div>
          ))}
        </div>
      )}
      {!pending && (
        <p className="text-sm">
          <span className="text-white/45">Destination:</span> <b>{incident.selected_hospital ?? "—"}</b>
        </p>
      )}
      {s === "NOTIFIED" && (
        <ActionButton disabled={disabled} onClick={() => act({ hospital_status: "ACCEPTED" })}>
          Mark accepted
        </ActionButton>
      )}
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
