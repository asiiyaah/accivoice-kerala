"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { MicIcon } from "@/components/VoiceButton";
import { useReport } from "@/lib/report-store";

export default function Home() {
  const router = useRouter();
  const { report, reset } = useReport();

  function startReport() {
    reset();
    router.push("/report");
  }

  return (
    <main className="flex flex-1 flex-col">
      <header className="flex items-center gap-2">
        <span className="grid h-9 w-9 place-items-center rounded-lg bg-red-700 text-lg text-white">🚨</span>
        <div>
          <h1 className="text-lg font-bold leading-tight">AcciVoice Kerala</h1>
          <p className="text-xs text-slate-500">Voice-first accident reporting</p>
        </div>
      </header>

      <section className="flex flex-1 flex-col items-center justify-center gap-8 text-center">
        <div className="space-y-2">
          <h2 className="text-3xl font-extrabold tracking-tight">Saw an accident?</h2>
          <p className="text-slate-600">
            Just tell us what you see — in Malayalam, Manglish or English.
            <br />
            No forms to fill.
          </p>
        </div>

        <button
          type="button"
          onClick={startReport}
          className="flex aspect-square w-64 max-w-full flex-col items-center justify-center gap-3 rounded-full bg-red-600 text-white shadow-[0_12px_40px_-8px_rgba(220,38,38,0.6)] ring-8 ring-red-100 transition active:scale-95"
        >
          <MicIcon className="h-16 w-16" />
          <span className="text-2xl font-extrabold leading-tight">
            Report
            <br />
            Accident
          </span>
        </button>

        <p className="text-sm text-slate-500" lang="ml">
          അപകടം കണ്ടോ? ടാപ്പ് ചെയ്ത് സംസാരിക്കൂ
        </p>
      </section>

      <footer className="space-y-3 text-center">
        {report.incidentId && (
          <Link
            href={`/incidents/${report.incidentId}`}
            className="block rounded-xl border border-slate-200 bg-white px-4 py-3 font-semibold text-slate-800 shadow-sm"
          >
            View your report {report.incidentId} →
          </Link>
        )}
        <p className="text-xs text-slate-500">
          In immediate danger? Call <a href="tel:112" className="font-bold text-red-700 underline">112</a>
        </p>
      </footer>
    </main>
  );
}
