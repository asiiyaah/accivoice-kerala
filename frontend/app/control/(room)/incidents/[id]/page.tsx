"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useState } from "react";
import Icon from "@/components/Icon";
import VoiceButton from "@/components/VoiceButton";
import LocationCard from "@/components/control/LocationCard";
import LiveMap from "@/components/control/Map";
import ResponsePanels from "@/components/control/ResponsePanels";
import VerificationPanel, { VerificationChip, WitnessContact } from "@/components/control/VerificationPanel";
import { PageHeader, Panel, PriorityTag } from "@/components/control/ui";
import { policeOnly, rejectReport, requestHospital, resolveIncident, updateResponse, verifyReport, voiceUpdate } from "@/lib/api";
import { parseVoiceUpdate } from "@/lib/mock";
import { type PlannedStep, type PoliceAction, type Skipped, planPoliceActions } from "@/lib/voice-commands";
import { cap, clock, statusLabel, timeAgo } from "@/lib/format";
import { useIncident, useNow } from "@/lib/hooks";
import type { Incident, ResponseUpdate } from "@/types/incident";

export default function CommandView() {
  const { id } = useParams<{ id: string }>();
  const { data: incident, error, updatedAt, setData } = useIncident(id);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmResolve, setConfirmResolve] = useState(false);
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
      }
    },
    [setData],
  );

  const act = useCallback(
    (patch: ResponseUpdate) => run(() => updateResponse(id, patch, incident)),
    [id, run, incident],
  );

  if (!incident) {
    return (
      <>
        <PageHeader eyebrow={<Back />} title={id} updatedAt={updatedAt} error={error} />
        <p className="px-8 py-10 text-white/50">{error ?? "Loading incident…"}</p>
      </>
    );
  }

  const resolved = incident.status === "RESOLVED";
  const focus: [number, number] | null =
    incident.latitude != null && incident.longitude != null ? [incident.latitude, incident.longitude] : null;
  const [said, ...fixes] = incident.transcript.split(/\n*Correction from witness:\s*/);

  return (
    <>
      <PageHeader
        eyebrow={<Back />}
        title={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="font-mono text-hazard">{incident.id}</span>
            <PriorityTag priority={incident.priority} resolved={resolved} />
            <span
              className={`rounded-md px-2 py-1 text-[11px] font-bold uppercase tracking-wider ${
                resolved ? "bg-emerald-500/15 text-emerald-300" : incident.status === "REPORTED" ? "bg-hazard/15 text-hazard" : "bg-sky-500/15 text-sky-300"
              }`}
            >
              {statusLabel(incident.status)}
            </span>
            <VerificationChip status={incident.verification_status} />
          </span>
        }
        updatedAt={updatedAt}
        error={error}
        right={
          !resolved &&
          (confirmResolve ? (
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setConfirmResolve(false)} className="px-3 py-2 text-sm font-semibold text-white/60">
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => run(() => resolveIncident(id)).then(() => setConfirmResolve(false))}
                className="rounded-xl bg-go px-4 py-2.5 text-sm font-bold text-white"
              >
                Confirm resolve
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmResolve(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-night-line px-4 py-2.5 text-sm font-bold hover:bg-white/5"
            >
              <Icon name="check" className="h-4 w-4" /> Resolve incident
            </button>
          ))
        }
      />

      <div className="px-4 pb-10 pt-5 md:px-8">
        <p className="mb-5 text-sm text-white/55">
          <b className="font-display text-xl text-white">{incident.location}</b>
          <span className="mx-2">·</span>reported {clock(incident.created_at)} ({timeAgo(incident.created_at, now)})
        </p>

        {actionError && (
          <p role="alert" className="mb-5 rounded-xl border border-signal/40 bg-signal/10 p-3 text-sm text-red-200">
            {actionError}
          </p>
        )}

        {!resolved && incident.verification_status !== "PENDING" && (
          <ClosingChecklist incident={incident} busy={busy} onResolve={() => run(() => resolveIncident(id))} />
        )}

        <VerificationPanel
          incident={incident}
          busy={busy}
          onVerify={() => run(() => verifyReport(id))}
          onReject={(reason, note) => run(() => rejectReport(id, reason, note))}
        />

        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <div className="space-y-6">
            <Panel title="Response coordination" bodyClassName="">
              <ResponsePanels
                incident={incident}
                act={act}
                busy={busy}
                onRequestHospital={() => run(() => requestHospital(id))}
              />
            </Panel>

            {!resolved && <OfficerVoiceUpdate id={id} current={incident} onDone={setData} />}

            <Panel title="Accident information" right={<span className="hidden text-[11px] text-white/40 sm:inline">AI-extracted · confirmed by witness</span>}>
              <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm md:grid-cols-4">
                <Fact k="Vehicles" v={incident.vehicles.map(cap).join(" + ") || "Not mentioned"} />
                <Fact k="Injury" v={incident.injury_reported ? "Reported" : "None reported"} alert={incident.injury_reported} />
                <Fact k="Road" v={incident.road_blocked ? "Blocked" : "Not blocked"} alert={incident.road_blocked} />
                <Fact
                  k="Coordinates"
                  v={focus ? `${focus[0].toFixed(4)}, ${focus[1].toFixed(4)}` : "Unknown"}
                  mono
                />
                <div className="col-span-2 md:col-span-4">
                  <dt className="text-[11px] text-white/45">Witness (police only — not shared with hospitals)</dt>
                  <dd className="mt-1">
                    <WitnessContact incident={incident} />
                  </dd>
                </div>
              </dl>
              {said.trim() && (
                <figure className="mt-5 rounded-xl border border-night-line bg-night p-4">
                  <figcaption className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/40">Witness said</figcaption>
                  <blockquote className="mt-1.5 font-display text-lg leading-snug">&ldquo;{said.trim()}&rdquo;</blockquote>
                  {fixes.map((f, i) => (
                    <p key={i} className="mt-2 border-l-2 border-hazard pl-3 text-sm text-white/70">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-white/40">Correction</span>
                      <br />
                      {f.trim()}
                    </p>
                  ))}
                </figure>
              )}
            </Panel>
          </div>

          <div className="space-y-6">
            <LocationCard incident={incident} />
            <Panel title="Location & nearby facilities" bodyClassName="h-64 md:h-80">
              <LiveMap incidents={[incident]} selectedId={incident.id} focus={focus} />
            </Panel>
            <Panel title="Timeline">
              <ControlTimeline incident={incident} />
            </Panel>
          </div>
        </div>
      </div>
    </>
  );
}

function Back() {
  return (
    <Link href="/control/incidents" className="inline-flex items-center gap-1.5 hover:text-white">
      <Icon name="back" className="h-3.5 w-3.5" /> Incidents
    </Link>
  );
}

/**
 * After the response: tells the control room when every responder is done, so the incident can be closed.
 * Police on scene · patient handed over at the hospital (or no medical help needed) · traffic normal.
 */
function ClosingChecklist({ incident: i, busy, onResolve }: { incident: Incident; busy: boolean; onResolve: () => void }) {
  const needsMedical = i.injury_reported || !["NOT_REQUIRED"].includes(String(i.ambulance_status));
  // Officers attend injury accidents and blocked roads (or once dispatched). A minor accident —
  // no injury, road clear — can be closed after verification without sending anyone.
  const policeNeeded = i.injury_reported || i.road_blocked || i.police_status !== "PENDING";
  const items = [
    ...(policeNeeded ? [{ label: "Police on scene", done: i.police_status === "ARRIVED" }] : []),
    ...(needsMedical
      ? [{ label: "Patient handed over at the hospital", done: i.ambulance_status === "AT_HOSPITAL" }]
      : []),
    ...(["NOT_REQUIRED", "NORMAL"].includes(String(i.traffic_status)) && !i.road_blocked
      ? []
      : [{ label: "Traffic back to normal", done: ["NOT_REQUIRED", "NORMAL"].includes(String(i.traffic_status)) }]),
  ];
  const open = items.filter((x) => !x.done);
  if (open.length) {
    // Shown from verification onwards, so police always see what is left before closing.
    return (
      <p className="mb-6 rounded-xl border border-night-line bg-white/[0.03] px-4 py-3 text-sm text-white/60">
        <b className="text-white/80">Before closing:</b> {open.map((x) => x.label.toLowerCase()).join(" · ")}
      </p>
    );
  }
  return (
    <section className="mb-6 flex flex-col gap-3 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="text-sm text-emerald-100">
        <p className="font-display text-lg font-bold text-emerald-300">
          {items.length ? "Ready to close — every responder is done" : "Ready to close — minor, no attendance needed"}
        </p>
        <p className="mt-0.5 text-emerald-100/80">
          {items.length
            ? items.map((x) => x.label).join(" · ")
            : "No injury and the road is clear, so officers don't need to go. Closing records it as closed without police attendance."}
        </p>
      </div>
      <button
        type="button"
        disabled={busy}
        onClick={onResolve}
        className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-go px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
      >
        <Icon name="check" className="h-4 w-4" strokeWidth={2.6} /> Resolve incident
      </button>
    </section>
  );
}

function Fact({ k, v, alert, mono }: { k: string; v: string; alert?: boolean; mono?: boolean }) {
  return (
    <div>
      <dt className="text-[11px] text-white/45">{k}</dt>
      <dd className={`mt-0.5 font-semibold ${alert ? "text-red-300" : ""} ${mono ? "font-mono text-xs" : ""}`}>{v}</dd>
    </div>
  );
}

function ControlTimeline({ incident }: { incident: Incident }) {
  const events = [...(incident.timeline ?? [])].sort((a, b) => a.time.localeCompare(b.time)).reverse();
  if (!events.length) return <p className="text-sm text-white/40">No events yet.</p>;
  return (
    <ol className="space-y-0">
      {events.map((e, i) => (
        <li key={`${e.time}-${i}`} className="flex gap-3">
          <div className="flex w-3 flex-col items-center">
            <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${i === 0 ? "bg-signal ring-4 ring-signal/20" : "bg-white/20"}`} />
            {i < events.length - 1 && <span className="w-px flex-1 bg-night-line" />}
          </div>
          <div className="flex-1 pb-4">
            <div className="flex items-baseline justify-between gap-3">
              <p className={`text-sm ${i === 0 ? "font-bold" : "text-white/75"}`}>{e.event}</p>
              <time className="shrink-0 font-mono text-[11px] text-white/40">{clock(e.time)}</time>
            </div>
            {e.actor && <p className="text-[11px] text-white/35">{e.actor}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}

function OfficerVoiceUpdate({ id, current, onDone }: { id: string; current: Incident; onDone: (i: Incident) => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  /** What the system understood, shown for confirmation before anything changes. */
  const [preview, setPreview] = useState<{ field: string; from: string; to: string }[] | null>(null);
  /** Spoken commands (verify, request hospital, close) that will run on confirm. */
  const [plan, setPlan] = useState<{ steps: PlannedStep<PoliceAction>[]; skipped: Skipped[] }>({ steps: [], skipped: [] });
  const onSpeech = useCallback((t: string) => {
    setText(t);
    setPreview(null);
  }, []);

  function understand() {
    if (!text.trim()) return;
    setResult(null);
    // Police may only change police and traffic; hospital & ambulance are the hospital's.
    const parsed = policeOnly(parseVoiceUpdate(text));
    setPlan(planPoliceActions(text, current));
    setPreview(
      Object.entries(parsed)
        .filter(([k, v]) => k.endsWith("_status") && v !== current[k as keyof Incident])
        .map(([k, v]) => ({ field: cap(k.replace("_status", "")), from: String(current[k as keyof Incident]), to: String(v) })),
    );
  }

  async function confirm() {
    if (busy) return;
    setBusy(true);
    const has = (a: PoliceAction) => plan.steps.some((s) => s.step === a);
    try {
      // Order matters: verify first, then statuses (and the words, logged), then a hospital, then close.
      if (has("verify")) onDone(await verifyReport(id));
      const { applied, incident } = await voiceUpdate(id, text);
      let latest = incident;
      if (has("request-hospital")) latest = await requestHospital(id);
      if (has("resolve")) latest = await resolveIncident(id);
      onDone(latest);
      const n = Object.keys(applied).filter((k) => k.endsWith("_status")).length + plan.steps.length;
      setResult(n ? `Done: ${n} action${n > 1 ? "s" : ""}, and the officer's words were logged.` : "Logged to the timeline.");
      setText("");
      setPreview(null);
      setPlan({ steps: [], skipped: [] });
    } catch (e) {
      setResult(e instanceof Error ? e.message : "Voice update failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel title="Voice commands & updates" right={<span className="hidden text-[11px] text-white/40 sm:inline">Speak, check, confirm</span>}>
      <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
        <VoiceButton size="md" tone="dark" lang="en-IN" onTranscript={onSpeech} label="Speak update" />
        <div className="w-full flex-1 space-y-3">
          <textarea
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setPreview(null);
            }}
            rows={2}
            placeholder="“Verify report, dispatch police and start diversion” — or any update, e.g. “Police team has reached the location.”"
            aria-describedby="officer-wispr-hint"
            className="w-full resize-none rounded-xl border border-night-line bg-night p-3 text-sm outline-none placeholder:text-white/25 focus:border-hazard"
          />
          <p id="officer-wispr-hint" className="-mt-1.5 flex items-start gap-1.5 text-xs text-white/45">
            <Icon name="mic" className="mt-px h-3.5 w-3.5 shrink-0 text-hazard" />
            Click the box and hold your Wispr Flow key to dictate (Fn on Mac, Ctrl + Win on Windows) — or tap the mic.
            Every update is saved to the timeline.
          </p>

          {preview === null ? (
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-white/55" aria-live="polite">{result}</p>
              <button
                type="button"
                onClick={understand}
                disabled={!text.trim()}
                className="shrink-0 rounded-xl bg-white px-4 py-2 text-sm font-bold text-night disabled:opacity-40"
              >
                Check update
              </button>
            </div>
          ) : (
            <div className="rounded-xl border border-hazard/40 bg-hazard/5 p-3" aria-live="polite">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-hazard">Understood</p>
              {preview.length || plan.steps.length ? (
                <ul className="mt-2 space-y-1 text-sm">
                  {plan.steps
                    .filter((s) => s.step === "verify")
                    .map((s) => (
                      <li key={s.step}>
                        <b className="text-emerald-300">✓ {s.label}</b>
                      </li>
                    ))}
                  {preview.map((c) => (
                    <li key={c.field}>
                      <b>{c.field}</b> <span className="text-white/45">{statusLabel(c.from)} →</span>{" "}
                      <b className="text-sky-300">{statusLabel(c.to)}</b>
                    </li>
                  ))}
                  {plan.steps
                    .filter((s) => s.step !== "verify")
                    .map((s) => (
                      <li key={s.step}>
                        <b className="text-emerald-300">✓ {s.label}</b>
                      </li>
                    ))}
                </ul>
              ) : (
                <p className="mt-1 text-sm text-white/70">No command recognised — it will be logged as a note.</p>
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
              <p className="mt-2 text-xs text-white/45">Nothing changes until you confirm. Rejecting a report stays a button.</p>
              <div className="mt-3 flex justify-end gap-2">
                <button type="button" onClick={() => setPreview(null)} className="px-3 py-2 text-sm font-semibold text-white/60">
                  Edit
                </button>
                <button
                  type="button"
                  onClick={confirm}
                  disabled={busy}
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
