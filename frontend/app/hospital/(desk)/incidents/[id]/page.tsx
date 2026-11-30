"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useState } from "react";
import Icon from "@/components/Icon";
import { STAGES } from "@/components/ServiceTracker";
import LocationCard from "@/components/control/LocationCard";
import LiveMap from "@/components/control/Map";
import { ActionButton, Note, Stepper, eta } from "@/components/control/ResponsePanels";
import { VerificationChip } from "@/components/control/VerificationPanel";
import { PageHeader, Panel, PriorityTag, StatusText } from "@/components/control/ui";
import { type AmbulanceAction, USE_MOCK, ambulanceAction, hospitalDecision } from "@/lib/api";
import { cap, clock, statusLabel, timeAgo } from "@/lib/format";
import { useHospitalIncident, useHospitalName, useNearby, useNow } from "@/lib/hooks";
import type { Incident } from "@/types/incident";

export default function HospitalIncident() {
  const { id } = useParams<{ id: string }>();
  const { data: incident, error, updatedAt, setData } = useHospitalIncident(id);
  const hospital = useHospitalName(incident ? [incident] : null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmDecline, setConfirmDecline] = useState(false);
  const now = useNow(15000);

  const run = useCallback(
    async (fn: () => Promise<Incident>) => {
      setBusy(true);
      setActionError(null);
      try {
        setData(await fn());
      } catch (e) {
        setActionError(e instanceof Error ? e.message : "Action failed");
      } finally {
        setBusy(false);
        setConfirmDecline(false);
      }
    },
    [setData],
  );
  const decide = (accept: boolean) => run(() => hospitalDecision(id, hospital, accept));
  const ambulance = (action: AmbulanceAction, unit?: string) => run(() => ambulanceAction(id, hospital, action, unit));

  if (!incident) {
    return (
      <>
        <div className="-mx-4 md:-mx-8">
          <PageHeader eyebrow={<Back />} title={id} updatedAt={updatedAt} error={error} />
        </div>
        <p className="py-10 text-white/50">{error ?? "Loading incident…"}</p>
      </>
    );
  }

  const resolved = incident.status === "RESOLVED";
  const status = String(incident.hospital_status);
  const accepted = status === "ACCEPTED";
  const focus: [number, number] | null =
    incident.latitude != null && incident.longitude != null ? [incident.latitude, incident.longitude] : null;

  return (
    <>
      <div className="-mx-4 md:-mx-8">
        <PageHeader
          eyebrow={<Back />}
          title={
            <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <span className="font-mono text-hazard">{incident.id}</span>
              <PriorityTag priority={incident.priority} resolved={resolved} />
              <VerificationChip status={incident.verification_status} />
            </span>
          }
          updatedAt={updatedAt}
          error={error}
        />
      </div>

      <p className="mt-5 text-sm text-white/55">
        <b className="font-display text-xl text-white">{incident.location}</b>
        <span className="mx-2">·</span>reported {clock(incident.created_at)} ({timeAgo(incident.created_at, now)})
      </p>

      {incident.verification_status === "PENDING" && !resolved && (
        <p className="mt-4 rounded-xl border border-hazard/50 bg-hazard/10 p-3 text-sm text-white/80">
          <b className="text-hazard">Pre-alert — police are still verifying this report.</b> An injury was reported, so you can
          get ready now. If police find it false, it will show here as withdrawn.
        </p>
      )}

      {actionError && (
        <p role="alert" className="mt-4 rounded-xl border border-signal/40 bg-signal/10 p-3 text-sm text-red-200">
          {actionError}
        </p>
      )}

      <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          {/* 1 — Hospital decision */}
          <Panel title="1 · Hospital response" right={<StatusText status={status} />}>
            {status === "WITHDRAWN" ? (
              <Note>
                <b className="text-white">Withdrawn by police.</b> The report was rejected after checking — no action needed.
              </Note>
            ) : resolved ? (
              <Note>This incident is resolved.</Note>
            ) : status === "DECLINED" ? (
              <Note>You declined this patient. The control room has been informed.</Note>
            ) : accepted ? (
              <div className="flex items-center gap-3 rounded-xl bg-emerald-500/10 p-4 text-sm text-emerald-200">
                <Icon name="check" className="h-5 w-5 shrink-0" strokeWidth={2.6} />
                <span>
                  <b>{hospital}</b> has accepted this patient. Coordinate the ambulance below.
                </span>
              </div>
            ) : status === "NOTIFIED" ? (
              <div className="space-y-4">
                <Note>
                  This incident was assigned to <b className="text-white">{hospital}</b> as the nearest active hospital.
                  Accept to receive the patient and manage the ambulance.
                </Note>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => decide(true)}
                    className="inline-flex items-center gap-2 rounded-xl bg-go px-5 py-3 text-sm font-bold text-white disabled:opacity-50"
                  >
                    <Icon name="check" className="h-4 w-4" strokeWidth={2.6} /> Accept incident
                  </button>
                  {confirmDecline ? (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => decide(false)}
                        className="rounded-xl bg-signal px-4 py-3 text-sm font-bold text-white disabled:opacity-50"
                      >
                        Confirm decline
                      </button>
                      <button type="button" onClick={() => setConfirmDecline(false)} className="px-3 text-sm font-semibold text-white/60">
                        Cancel
                      </button>
                    </>
                  ) : (
                    <ActionButton tone="ghost" disabled={busy} onClick={() => setConfirmDecline(true)}>
                      Decline
                    </ActionButton>
                  )}
                </div>
                {confirmDecline && <p className="text-xs text-white/50">The control room will see that you declined.</p>}
              </div>
            ) : (
              <Note>No action needed from {hospital} right now.</Note>
            )}
          </Panel>

          {/* 2 — Ambulance (only once accepted) */}
          <Panel title="2 · Ambulance" right={<StatusText status={incident.ambulance_status} />}>
            {accepted && !resolved ? (
              <AmbulanceFlow incident={incident} onAction={ambulance} busy={busy} focus={focus} />
            ) : (
              <Note>
                {resolved
                  ? "This incident is resolved."
                  : "Accept the incident first — then request and dispatch an ambulance from here."}
              </Note>
            )}
          </Panel>

          <Panel title="As reported by the witness" right={<span className="text-[11px] text-white/40">Not a medical assessment</span>}>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm sm:grid-cols-3">
              <Fact k="Injury" v={incident.injury_reported ? "Reported" : "None reported"} alert={incident.injury_reported} />
              <Fact k="Vehicles" v={incident.vehicles.map(cap).join(" + ") || "Not mentioned"} />
              <Fact k="Road" v={incident.road_blocked ? "Blocked" : "Not blocked"} />
              <div>
                <dt className="text-[11px] text-white/45">Police</dt>
                <dd className="mt-0.5"><StatusText status={incident.police_status} /></dd>
              </div>
            </dl>
            {incident.transcript && (
              <blockquote className="mt-4 rounded-xl border border-night-line bg-night p-4 font-display text-base leading-snug">
                &ldquo;{incident.transcript.split(/\n*Correction from witness:/)[0].trim()}&rdquo;
              </blockquote>
            )}
          </Panel>
        </div>

        <div className="space-y-6">
          <LocationCard incident={incident} />
          <Panel title="Location" bodyClassName="h-64 md:h-80">
            <LiveMap incidents={[incident]} selectedId={incident.id} focus={focus} facilityTypes={["hospital", "ambulance"]} />
          </Panel>
          <Panel title="Response timeline">
            <ol className="space-y-3">
              {[...(incident.timeline ?? [])]
                .sort((a, b) => a.time.localeCompare(b.time))
                .reverse()
                .map((e, i) => (
                  <li key={`${e.time}-${i}`} className="flex items-baseline justify-between gap-3 text-sm">
                    <span className={i === 0 ? "font-bold" : "text-white/70"}>{e.event}</span>
                    <time className="shrink-0 font-mono text-[11px] text-white/40">{clock(e.time)}</time>
                  </li>
                ))}
            </ol>
          </Panel>
        </div>
      </div>
    </>
  );
}

function AmbulanceFlow({
  incident,
  onAction,
  busy,
  focus,
}: {
  incident: Incident;
  onAction: (action: AmbulanceAction, unit?: string) => void;
  busy: boolean;
  focus: [number, number] | null;
}) {
  const s = incident.ambulance_status;
  const units = useNearby(focus, "ambulance", 3) ?? [];

  if (s === "NOT_REQUIRED")
    return (
      <div className="space-y-4">
        <Note>
          Two steps from you: <b>1. Request</b> an ambulance, then <b>2. Dispatch</b> the nearest unit. After that the
          crew reports <b>en route</b> and <b>on scene</b>{USE_MOCK ? " (simulated automatically in this demo)" : ""}.
        </Note>
        <ActionButton disabled={busy} onClick={() => onAction("request")}>
          1 · Request ambulance
        </ActionButton>
      </div>
    );

  return (
    <div className="space-y-5">
      <Stepper stages={STAGES.ambulance} status={s} />
      {s === "REQUESTED" && (
        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/45">
            2 · Dispatch a unit{units.length ? " — nearest first (simulated fleet)" : ""}
          </p>
          {units.map((u, i) => (
            <div key={u.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-night-line p-3 text-sm">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-move/20 text-sky-300">
                <Icon name="ambulance" className="h-4 w-4" />
              </span>
              <span className="flex-1">
                <span className="font-semibold">{u.name}</span>
                <span className="block font-mono text-xs text-white/50">
                  {u.distance.toFixed(1)} km · ~{eta(u.distance)}
                </span>
              </span>
              <ActionButton disabled={busy} tone={i === 0 ? "primary" : "ghost"} onClick={() => onAction("dispatch", u.name)}>
                Dispatch
              </ActionButton>
            </div>
          ))}
          {!units.length && (
            <ActionButton disabled={busy} onClick={() => onAction("dispatch")}>
              Dispatch ambulance
            </ActionButton>
          )}
        </div>
      )}
      {incident.selected_ambulance && (
        <p className="text-sm">
          <span className="text-white/45">Unit:</span> <b>{incident.selected_ambulance}</b>
        </p>
      )}
      {(s === "DISPATCHED" || s === "EN_ROUTE" || s === "ARRIVED" || s === "TRANSPORTING") && (
        <div className="space-y-3">
          <Note>
            {
              {
                DISPATCHED: "Dispatched — waiting for the crew to set off.",
                EN_ROUTE: "On the way to the scene.",
                ARRIVED: "On scene — the crew is treating the patient before bringing them in.",
                TRANSPORTING: "Patient on board and on the way here. Get the emergency team ready to receive them.",
              }[s]
            }{" "}
            {USE_MOCK
              ? "In this demo the crew's updates arrive by themselves, through to the handover here."
              : "Mark each step when the crew reports it."}
          </Note>
          <ActionButton
            disabled={busy}
            tone={USE_MOCK ? "ghost" : "primary"}
            onClick={() =>
              onAction(({ DISPATCHED: "en-route", EN_ROUTE: "arrived", ARRIVED: "transporting", TRANSPORTING: "at-hospital" } as const)[s])
            }
          >
            {
              {
                DISPATCHED: "Mark en route",
                EN_ROUTE: "Mark arrived at scene",
                ARRIVED: "Mark patient on board",
                TRANSPORTING: "Mark patient received here",
              }[s]
            }
            {USE_MOCK ? " now" : ""}
          </ActionButton>
        </div>
      )}
      {s === "AT_HOSPITAL" && (
        <div className="flex items-center gap-3 rounded-xl bg-emerald-500/10 p-4 text-sm text-emerald-200">
          <Icon name="check" className="h-5 w-5 shrink-0" strokeWidth={2.6} />
          <span>
            <b>Patient received.</b> Care continues in the hospital — nothing more to do in AcciVoice. The control room
            closes the incident.
          </span>
        </div>
      )}
    </div>
  );
}

function Back() {
  return (
    <Link href="/hospital" className="inline-flex items-center gap-1.5 hover:text-white">
      <Icon name="back" className="h-3.5 w-3.5" /> Dashboard
    </Link>
  );
}

function Fact({ k, v, alert }: { k: string; v: string; alert?: boolean }) {
  return (
    <div>
      <dt className="text-[11px] text-white/45">{k}</dt>
      <dd className={`mt-0.5 font-semibold ${alert ? "text-red-300" : ""}`}>{v}</dd>
    </div>
  );
}
