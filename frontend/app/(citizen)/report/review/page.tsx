"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import AccidentSummary from "@/components/AccidentSummary";
import Icon from "@/components/Icon";
import ReportHeader from "@/components/ReportHeader";
import VoiceButton from "@/components/VoiceButton";
import { analyze, withCorrection } from "@/lib/api";
import { useReport } from "@/lib/report-store";

export default function Review() {
  const router = useRouter();
  const { report, ready, update } = useReport();
  const [correcting, setCorrecting] = useState(false);
  const [correction, setCorrection] = useState("");
  const [busy, setBusy] = useState<null | "correct">(null);
  const [error, setError] = useState<string | null>(null);
  const [updated, setUpdated] = useState(false);
  const correctionRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (ready && !report.analysis) router.replace("/report/listening");
  }, [ready, report.analysis, router]);

  useEffect(() => {
    if (correcting) correctionRef.current?.focus();
  }, [correcting]);

  const onCorrectionSpeech = useCallback((t: string) => setCorrection(t), []);

  const analysis = report.analysis;
  if (!ready || !analysis) return null;

  async function applyCorrection() {
    if (!correction.trim() || busy) return;
    setBusy("correct");
    setError(null);
    try {
      const transcript = withCorrection(report.transcript, correction);
      const next = await analyze(transcript);
      update({ transcript, analysis: next });
      setCorrection("");
      setCorrecting(false);
      setUpdated(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't apply the correction");
    } finally {
      setBusy(null);
    }
  }

  // Confirming moves on to the contact step; the incident is created there.
  function confirm() {
    if (busy || !analysis?.location) return;
    router.push("/report/details");
  }

  const missingLocation = !analysis.location;
  const [said, ...fixes] = report.transcript.split(/\n*Correction from witness:\s*/);

  return (
    <main className="flex flex-1 flex-col">
      <ReportHeader back={{ href: "/report/listening", label: "Speak again" }} step={1} />

      <section className="mt-8 flex-1 space-y-4">
        <div className="animate-rise">
          <h1 className="font-display text-[34px] font-bold leading-[1.05] tracking-tight">
            Here&apos;s what I understood.
          </h1>
          <p className="mt-1.5 text-ink-2">
            {updated ? "Updated with your correction. Look right now?" : "Is this right? Nothing is sent until you confirm and submit."}
          </p>
        </div>

        <div key={JSON.stringify(analysis)} className="animate-rise">
          <AccidentSummary data={analysis} />
        </div>

        <GapsHint analysis={analysis} />

        {missingLocation && (
          <p className="flex gap-2.5 rounded-xl border border-hazard bg-hazard-soft p-3.5 text-sm text-ink">
            <Icon name="pin" className="h-5 w-5 shrink-0" />
            <span>
              <b>Where did it happen?</b> Responders need a place. Tap <b>Correct</b> and say a junction
              or nearby landmark.
            </span>
          </p>
        )}

        <details className="group rounded-2xl border border-line bg-card/60 px-4 py-3 text-sm">
          <summary className="flex cursor-pointer list-none items-center justify-between font-bold text-ink-2">
            What you said
            <span className="text-ink-3 transition group-open:rotate-180" aria-hidden>▾</span>
          </summary>
          <p className="mt-2 font-display text-base leading-snug text-ink">&ldquo;{said.trim()}&rdquo;</p>
          {fixes.map((f, i) => (
            <p key={i} className="mt-2 border-l-2 border-hazard pl-2.5 text-ink-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-ink-3">Correction</span>
              <br />
              {f.trim()}
            </p>
          ))}
        </details>

        {error && (
          <p role="alert" className="rounded-xl bg-signal-soft p-3 text-sm font-medium text-signal-deep">
            {error}
          </p>
        )}
      </section>

      {correcting ? (
        <div className="sticky bottom-4 mt-6 animate-rise rounded-3xl bg-ink p-5 text-white shadow-2xl">
          <div className="flex items-start justify-between">
            <div>
              <p className="font-display text-xl font-bold">What should I fix?</p>
              <p className="text-sm text-white/55">e.g. &ldquo;I said Kakkanad, not Kalamassery&rdquo;</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setCorrecting(false);
                setCorrection("");
              }}
              className="-mr-1 -mt-1 rounded-full px-2 py-1 text-sm font-semibold text-white/55 hover:text-white"
            >
              Cancel
            </button>
          </div>
          <label htmlFor="correction" className="sr-only">Correction</label>
          <textarea
            id="correction"
            ref={correctionRef}
            value={correction}
            onChange={(e) => setCorrection(e.target.value)}
            rows={2}
            placeholder="Speak or type the correction…"
            className="mt-3 w-full resize-none rounded-xl bg-night-2 p-3 font-display text-lg text-white caret-signal outline-none ring-1 ring-night-line placeholder:text-white/25 focus:ring-hazard"
          />
          <div className="mt-3 flex items-center gap-3">
            <VoiceButton size="md" tone="dark" onTranscript={onCorrectionSpeech} label="Say correction" />
            <button
              type="button"
              onClick={applyCorrection}
              disabled={!correction.trim() || busy !== null}
              className="flex-1 rounded-2xl bg-hazard py-4 font-bold text-ink disabled:bg-night-line disabled:text-white/35"
            >
              {busy === "correct" ? "Updating…" : "Update details"}
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-[auto_1fr] gap-2.5">
          <button
            type="button"
            onClick={() => setCorrecting(true)}
            disabled={busy !== null}
            className="flex items-center gap-2 rounded-2xl border-2 border-ink bg-card px-5 py-[18px] font-bold"
          >
            <Icon name="edit" className="h-5 w-5" /> Correct
          </button>
          <button
            type="button"
            onClick={confirm}
            disabled={busy !== null || missingLocation}
            className="flex items-center justify-center gap-2 rounded-2xl bg-go py-[18px] text-lg font-bold text-white shadow-[inset_0_-4px_0_rgb(0_0_0/0.2)] transition active:translate-y-px disabled:bg-line disabled:text-ink-3 disabled:shadow-none"
          >
            <Icon name="check" className="h-5 w-5" strokeWidth={2.6} /> Looks right
          </button>
        </div>
      )}
    </main>
  );
}

const ASK: Record<string, string> = {
  injury_reported: "is anyone hurt?",
  road_blocked: "is the road blocked?",
  vehicles: "which vehicles are involved?",
};

/** Gently ask for facts the witness didn't mention or was unsure about (location has its own prompt). */
function GapsHint({ analysis }: { analysis: NonNullable<ReturnType<typeof useReport>["report"]["analysis"]> }) {
  const gaps = [...new Set([...(analysis.missing_fields ?? []), ...(analysis.uncertain_fields ?? [])])].filter((f) => ASK[f]);
  if (!gaps.length || !analysis.location) return null;
  return (
    <p className="rounded-xl border border-line bg-card px-4 py-3 text-sm text-ink-2">
      If you know, tap <b className="text-ink">Correct</b> and tell us: {gaps.map((g) => ASK[g]).join(" ")} It&apos;s fine
      to send without it.
    </p>
  );
}
