"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useReport } from "@/lib/report-store";

export default function Submitted() {
  const router = useRouter();
  const { report, ready } = useReport();

  useEffect(() => {
    if (ready && !report.incidentId) router.replace("/");
  }, [ready, report.incidentId, router]);

  if (!ready || !report.incidentId) return null;
  const injured = report.analysis?.injury_reported;

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
      <div className="grid h-24 w-24 place-items-center rounded-full bg-green-100 text-5xl" aria-hidden>
        ✅
      </div>
      <div className="space-y-2">
        <h1 className="text-2xl font-extrabold">Report sent. Help is being coordinated.</h1>
        <p className="text-slate-600">Your incident ID</p>
        <p className="font-mono text-4xl font-black tracking-wider text-red-700">{report.incidentId}</p>
      </div>

      <ul className="w-full space-y-2 rounded-2xl bg-white p-4 text-left text-sm shadow-sm">
        <li>👮 Police are being alerted</li>
        {injured && <li>🚑 An ambulance has been requested</li>}
        {report.analysis?.road_blocked && <li>🚧 Traffic response has been flagged</li>}
      </ul>

      {injured && (
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
          Stay safe. Don&apos;t move injured people unless there&apos;s immediate danger.
        </p>
      )}

      <div className="w-full space-y-3">
        <Link
          href={`/incidents/${report.incidentId}`}
          className="block rounded-2xl bg-red-600 py-5 text-xl font-bold text-white shadow-lg"
        >
          Track response →
        </Link>
        <Link href="/" className="block py-2 font-semibold text-slate-600">
          Back to home
        </Link>
      </div>
    </main>
  );
}
