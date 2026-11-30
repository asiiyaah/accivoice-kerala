"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useState } from "react";
import VoiceButton from "@/components/VoiceButton";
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
import { type HospitalStep, type PlannedStep, type Skipped, planHospitalSteps } from "@/lib/voice-commands";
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

          {!resolved && status !== "WITHDRAWN" && status !== "DECLINED" && (
            <HospitalVoiceCommands
              incident={incident}
              hospital={hospital}
              focus={focus}
              onDone={(i) => setData(i)}
            />
          )}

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


/**
 * Hospital desk by voice (Wispr Flow or the mic): "Accept patient, dispatch nearest ambulance",
 * "Patient on board", "Patient received". Shows what it understood; runs only on confirm, in order.
 * Declining stays a button.
 */
function HospitalVoiceCommands({
  incident,
  hospital,
  focus,
  onDone,
}: {
  incident: Incident;
  hospital: string;
  focus: [number, number] | null;
  onDone: (i: Incident) => void;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [plan, setPlan] = useState<{ steps: PlannedStep<HospitalStep>[]; skipped: Skipped[] } | null>(null);
  const nearest = (useNearby(focus, "ambulance", 1) ?? [])[0];
  const onSpeech = useCallback((t: string) => {
    setText(t);
    setPlan(null);
  }, []);

  async function confirm() {
    if (busy || !plan) return;
    setBusy(true);
    try {
      let latest = incident;
      for (const { step } of plan.steps) {
        latest =
          step === "accept"
            ? await hospitalDecision(incident.id, hospital, true)
            : await ambulanceAction(incident.id, hospital, step, step === "dispatch" ? nearest?.name : undefined);
      }
      onDone(latest);
      setResult(plan.steps.length ? `Done: ${plan.steps.map((s) => s.label.toLowerCase()).join(" · ")}.` : null);
      setText("");
      setPlan(null);
    } catch (e) {
      setResult(e instanceof Error ? e.message : "Voice command failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel title="Voice commands" right={<span className="hidden text-[11px] text-white/40 sm:inline">Speak, check, confirm</span>}>
      <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
        <VoiceButton size="md" tone="dark" lang="en-IN" onTranscript={onSpeech} label="Speak command" />
        <div className="w-full flex-1 space-y-3">
          <textarea
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setPlan(null);
            }}
            rows={2}
            aria-describedby="hospital-wispr-hint"
            placeholder="“Accept patient, dispatch nearest ambulance” · “Patient on board” · “Patient received”"
            className="w-full resize-none rounded-xl border border-night-line bg-night p-3 text-sm outline-none placeholder:text-white/25 focus:border-hazard"
          />
          <p id="hospital-wispr-hint" className="-mt-1.5 flex items-start gap-1.5 text-xs text-white/45">
            <Icon name="mic" className="mt-px h-3.5 w-3.5 shrink-0 text-hazard" />
            Click the box and hold your Wispr Flow key to dictate (Fn on Mac, Ctrl + Win on Windows) — or tap the mic.
          </p>
          {plan === null ? (
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-white/55" aria-live="polite">{result}</p>
              <button
                type="button"
                onClick={() => {
                  setResult(null);
                  setPlan(planHospitalSteps(text, incident));
                }}
                disabled={!text.trim()}
                className="shrink-0 rounded-xl bg-white px-4 py-2 text-sm font-bold text-night disabled:opacity-40"
              >
                Check command
              </button>
            </div>
          ) : (
            <div className="rounded-xl border border-hazard/40 bg-hazard/5 p-3" aria-live="polite">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-hazard">Understood</p>
              {plan.steps.length ? (
                <ol className="mt-2 space-y-1 text-sm">
                  {plan.steps.map((s, i) => (
                    <li key={s.step}>
                      <span className="text-white/45">{i + 1}.</span>{" "}
                      <b className="text-emerald-300">{s.label}</b>
                      {s.step === "dispatch" && nearest && <span className="text-white/45"> — {nearest.name}</span>}
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mt-1 text-sm text-white/70">No command it can run right now.</p>
              )}
              {plan.skipped.length > 0 && (
                <ul className="mt-2 space-y-0.5 text-xs text-white/50">
                  {plan.skipped.map((s) => (
                    <li key={s.label}>
                      Skipped: {s.label} — {s.why}
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-2 text-xs text-white/45">Nothing changes until you confirm. Declining stays a button.</p>
              <div className="mt-3 flex justify-end gap-2">
                <button type="button" onClick={() => setPlan(null)} className="px-3 py-2 text-sm font-semibold text-white/60">
                  Edit
                </button>
                <button
                  type="button"
                  onClick={confirm}
                  disabled={busy || !plan.steps.length}
                  className="rounded-xl bg-white px-4 py-2 text-sm font-bold text-night disabled:opacity-40"
                >
                  {busy ? "Applying…" : "Confirm"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </Panel>
  );
}
