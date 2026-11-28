"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import AccidentSummary from "@/components/AccidentSummary";
import BackLink from "@/components/BackLink";
import VoiceButton from "@/components/VoiceButton";
import { analyze, createIncident, withCorrection } from "@/lib/api";
import { useReport } from "@/lib/report-store";

export default function Review() {
  const router = useRouter();
  const { report, ready, update } = useReport();
  const [correcting, setCorrecting] = useState(false);
  const [correction, setCorrection] = useState("");
  const [busy, setBusy] = useState<null | "correct" | "submit">(null);
  const [error, setError] = useState<string | null>(null);
  const [showTranscript, setShowTranscript] = useState(false);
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
      const updated = await analyze(transcript);
      update({ transcript, analysis: updated });
      setCorrection("");
      setCorrecting(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't apply the correction");
    } finally {
      setBusy(null);
    }
  }

  async function confirm() {
    if (busy || !analysis) return;
    setBusy("submit");
    setError(null);
    try {
      const incident = await createIncident({ ...analysis, transcript: report.transcript });
      update({ incidentId: incident.id });
      router.push("/report/submitted");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't send the report");
      setBusy(null);
    }
  }

  const missingLocation = !analysis.location;

  return (
    <main className="flex flex-1 flex-col">
      <BackLink href="/report/listening" label="Speak again" />

      <section className="mt-4 flex-1 space-y-4">
        <div>
          <h1 className="text-2xl font-extrabold">Here&apos;s what I understood</h1>
          <p className="text-slate-600">Check the details. Is this right?</p>
        </div>

        <AccidentSummary data={analysis} />

        {missingLocation && (
          <p className="rounded-xl bg-amber-50 p-3 text-sm font-medium text-amber-800">
            Please tell us where it happened so responders can find it — tap <b>Correct</b> and say
            the place or a nearby landmark.
          </p>
        )}

        <div className="rounded-xl bg-white p-4 text-sm shadow-sm">
          <button
            type="button"
            onClick={() => setShowTranscript((s) => !s)}
            aria-expanded={showTranscript}
            className="flex w-full items-center justify-between font-semibold text-slate-700"
          >
            What you said <span aria-hidden>{showTranscript ? "▲" : "▼"}</span>
          </button>
          {showTranscript && (
            <p className="mt-2 whitespace-pre-wrap italic text-slate-600">{report.transcript}</p>
          )}
        </div>

        {correcting && (
          <div className="space-y-3 rounded-2xl border-2 border-amber-300 bg-amber-50 p-4">
            <p className="font-semibold text-amber-900">What should I fix?</p>
            <p className="-mt-2 text-sm text-amber-800">e.g. &ldquo;I said Kakkanad, not Kalamassery&rdquo;</p>
            <label htmlFor="correction" className="sr-only">Correction</label>
            <textarea
              id="correction"
              ref={correctionRef}
              value={correction}
              onChange={(e) => setCorrection(e.target.value)}
              rows={3}
              className="w-full resize-none rounded-xl border border-amber-300 bg-white p-3 text-lg outline-none focus:border-amber-500"
            />
            <div className="flex items-center justify-between gap-3">
              <VoiceButton size="md" onTranscript={onCorrectionSpeech} label="Say correction" />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCorrecting(false);
                    setCorrection("");
                  }}
                  className="rounded-xl px-4 py-3 font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={applyCorrection}
                  disabled={!correction.trim() || busy !== null}
                  className="rounded-xl bg-amber-500 px-4 py-3 font-bold text-white disabled:bg-slate-300"
                >
                  {busy === "correct" ? "Updating…" : "Update"}
                </button>
              </div>
            </div>
          </div>
        )}

        {error && (
          <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
            {error}
          </p>
        )}
      </section>

      {!correcting && (
        <div className="mt-6 grid grid-cols-[1fr_2fr] gap-3">
          <button
            type="button"
            onClick={() => setCorrecting(true)}
            disabled={busy !== null}
            className="rounded-2xl border-2 border-slate-300 bg-white py-5 text-lg font-bold text-slate-800"
          >
            ✏️ Correct
          </button>
          <button
            type="button"
            onClick={confirm}
            disabled={busy !== null || missingLocation}
            className="rounded-2xl bg-green-600 py-5 text-xl font-bold text-white shadow-lg transition active:scale-[0.98] disabled:bg-slate-300 disabled:shadow-none"
          >
            {busy === "submit" ? "Sending…" : "✅ Confirm & send"}
          </button>
        </div>
      )}
    </main>
  );
}
