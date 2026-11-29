"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Icon, { type IconName } from "@/components/Icon";
import ReportHeader from "@/components/ReportHeader";
import { USE_MOCK, getIncident } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { statusLabel } from "@/lib/format";
import { useReport } from "@/lib/report-store";
import type { Incident } from "@/types/incident";

export default function Submitted() {
  const router = useRouter();
  const { report, ready } = useReport();
  const { user } = useAuth("reporter");
  const linkedAccount = Boolean(
    user?.email && report.contact?.email && user.email.toLowerCase() === report.contact.email.toLowerCase(),
  );

  useEffect(() => {
    if (ready && !report.incidentId) router.replace("/");
  }, [ready, report.incidentId, router]);

  // Show what the backend actually recorded — never assume a dispatch happened.
  const [incident, setIncident] = useState<Incident | null>(null);
  useEffect(() => {
    if (report.incidentId) getIncident(report.incidentId).then(setIncident).catch(() => {});
  }, [report.incidentId]);

  if (!ready || !report.incidentId) return null;
  const a = report.analysis;

  const rows: { icon: IconName; t: string; s: string }[] = incident
    ? [
        { icon: "police", t: "Police", s: incident.police_status },
        { icon: "ambulance", t: "Ambulance", s: incident.ambulance_status },
        { icon: "hospital", t: incident.hospital?.name ?? incident.selected_hospital ?? "Hospital", s: incident.hospital_status },
        { icon: "traffic", t: "Traffic", s: incident.traffic_status },
      ].filter((r) => r.s !== "NOT_REQUIRED" || r.icon === "hospital" && incident.injury_reported) as { icon: IconName; t: string; s: string }[]
    : [];

  return (
    <main className="flex flex-1 flex-col">
      <ReportHeader step={3} />

      <section className="mt-8 flex-1">
        <div className="grid h-16 w-16 animate-rise place-items-center rounded-2xl bg-go text-white">
          <svg viewBox="0 0 24 24" className="h-9 w-9" fill="none" stroke="currentColor" strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="m5 12.5 4.5 4.5L19 7.5" strokeDasharray="40" className="animate-draw" />
          </svg>
        </div>
        <h1 className="mt-5 font-display text-[34px] font-bold leading-[1.05] tracking-tight">
          Report sent.
          <br />
          <span className="text-ink-2">Help is being coordinated.</span>
        </h1>

        <article className="mt-6 overflow-hidden rounded-2xl bg-ink text-white">
          <div className="px-5 pb-4 pt-5">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-white/45">Incident ID</p>
            <p className="mt-1 font-mono text-[40px] font-bold leading-none tracking-wide text-hazard">
              {report.incidentId}
            </p>
            {a?.location && <p className="mt-2 text-sm text-white/65">{a.location}</p>}
          </div>
          <div className="h-3 bg-[radial-gradient(circle_at_6px_50%,var(--color-paper)_5px,transparent_5.5px)] bg-[length:16px_12px] bg-repeat-x" aria-hidden />
          <ul className="space-y-3 px-5 pb-5 pt-4">
            <li className="flex animate-rise items-center gap-3 text-sm">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-go text-white">
                <Icon name="check" className="h-4 w-4" strokeWidth={2.6} />
              </span>
              <span className="flex-1">Incident registered</span>
              <span className="text-xs font-bold text-emerald-300">Done</span>
            </li>
            {rows.map((x, i) => (
              <li key={x.t} className="flex animate-rise items-center gap-3 text-sm" style={{ animationDelay: `${0.2 + i * 0.1}s` }}>
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-white/10">
                  <Icon name={x.icon} className="h-4 w-4" />
                </span>
                <span className="flex-1">{x.t}</span>
                <span className="text-xs font-bold text-hazard">
                  {x.s === "PENDING" || x.s === "NOT_REQUIRED" ? "Waiting" : statusLabel(x.s)}
                </span>
              </li>
            ))}
            {!incident && <li className="text-xs text-white/40">Checking response status…</li>}
          </ul>
          <p className="border-t border-white/10 px-5 py-3 text-[11px] text-white/40">
            Prototype — responses are simulated. No real emergency service is contacted.
          </p>
        </article>

        {a?.injury_reported && (
          <p className="mt-4 flex gap-2.5 rounded-xl border border-hazard bg-hazard-soft p-3.5 text-sm">
            <Icon name="injury" className="h-5 w-5 shrink-0" />
            <span>
              <b>Stay safe.</b> Don&apos;t move injured people unless they&apos;re in immediate danger.
            </span>
          </p>
        )}

        <TrackingNotice incidentId={report.incidentId} email={report.contact?.email} account={user?.email ?? null} />
      </section>

      <div className="mt-6 space-y-2">
        <Link
          href={`/incidents/${report.incidentId}`}
          className="flex items-center justify-center gap-2 rounded-2xl bg-signal py-5 text-lg font-bold text-white shadow-[inset_0_-4px_0_rgb(0_0_0/0.2)]"
        >
          {linkedAccount ? "Track the response" : "View report summary"} <Icon name="arrow" className="h-5 w-5" />
        </Link>
        <Link href="/" className="block py-2.5 text-center text-sm font-semibold text-ink-2">
          Back to home
        </Link>
      </div>
    </main>
  );
}

/** Where tracking updates go, and how to follow the report later. */
function TrackingNotice({
  incidentId,
  email,
  account,
}: {
  incidentId: string;
  email?: string | null;
  /** Signed-in reporter's email, if any. */
  account: string | null;
}) {
  // Reports filed while signed in with the same email are linked automatically.
  if (account && email && account === email.toLowerCase())
    return (
      <Link href="/reporter" className="mt-4 flex items-center justify-between rounded-xl border border-line bg-card p-4 text-sm">
        <span>
          Saved to <b>My Reports</b>
          <span className="block text-xs text-ink-3">{account}</span>
        </span>
        <Icon name="arrow" className="h-4 w-4" />
      </Link>
    );

  return (
    <div className="mt-4 rounded-xl border border-line bg-card p-4 text-sm">
      {email && (
        <p>
          Tracking link sent to <b>{email}</b>
          {USE_MOCK && (
            <span className="ml-1.5 rounded bg-paper-2 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-ink-3">
              simulated
            </span>
          )}
        </p>
      )}
      {USE_MOCK ? (
        <Link
          href={`/reporter/login?${new URLSearchParams({ mode: "register", next: `/incidents/${incidentId}`, ...(email ? { email } : {}) })}`}
          className="mt-2 inline-flex items-center gap-1 font-bold text-signal"
        >
          Create an account to track it <Icon name="arrow" className="h-4 w-4" />
        </Link>
      ) : (
        <p className="mt-1 text-ink-2">
          Use the secure tracking link in that email to follow live response updates without an account. It shows operational
          status and a safe timeline only. Creating an account later is optional; the separate account setup link can claim this report.
        </p>
      )}
    </div>
  );
}
