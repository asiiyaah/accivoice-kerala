"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import AccidentSummary from "@/components/AccidentSummary";
import ReportHeader from "@/components/ReportHeader";
import ServiceTracker, { STAGES } from "@/components/ServiceTracker";
import Timeline from "@/components/Timeline";
import { getIncident } from "@/lib/api";
import type { Incident } from "@/types/incident";

const POLL_MS = 4000;

function useElapsed(since?: string) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!since) return "";
  const s = Math.max(0, Math.floor((now - new Date(since).getTime()) / 1000));
  return s < 60 ? `${s}s ago` : s < 3600 ? `${Math.floor(s / 60)} min ago` : `${Math.floor(s / 3600)} h ago`;
}

export default function IncidentStatus() {
  const { id } = useParams<{ id: string }>();
  const [incident, setIncident] = useState<Incident | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastChecked, setLastChecked] = useState<number | null>(null);
  const elapsed = useElapsed(incident?.created_at);

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const data = await getIncident(id);
        if (!alive) return;
        setIncident(data);
        setError(null);
        setLastChecked(Date.now());
        if (data.status !== "RESOLVED") timer = setTimeout(poll, POLL_MS);
      } catch (e) {
        if (!alive) return;
        setError(e instanceof Error ? e.message : "Couldn't load incident");
        timer = setTimeout(poll, POLL_MS * 2);
      }
    }
    poll();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [id]);

  if (!incident) {
    return (
      <main className="flex flex-1 flex-col">
        <ReportHeader back={{ href: "/", label: "Home" }} />
        <div className="flex flex-1 items-center justify-center">
          {error ? (
            <p role="alert" className="rounded-xl bg-signal-soft p-4 text-sm font-medium text-signal-deep">{error}</p>
          ) : (
            <p className="font-mono text-sm text-ink-3">Loading {id}…</p>
          )}
        </div>
      </main>
    );
  }

  const resolved = incident.status === "RESOLVED";
  const headline = resolved
    ? "Resolved"
    : incident.status === "REPORTED"
      ? "Waiting for control room"
      : "Help is on the way";

  return (
    <main className="flex flex-1 flex-col gap-6">
      <ReportHeader back={{ href: "/", label: "Home" }} />

      <header className={`overflow-hidden rounded-2xl text-white ${resolved ? "bg-go" : "bg-ink"}`} aria-live="polite">
        <div className="flex items-start justify-between px-5 pt-5">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-white/45">Incident</p>
            <p className="mt-1 font-mono text-[30px] font-bold leading-none tracking-wide text-hazard">{incident.id}</p>
          </div>
          <p className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider">
            {!resolved && !incident.notLive && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-signal" />}
            {resolved ? "Closed" : incident.notLive ? "Saved copy" : "Live"}
          </p>
        </div>
        <div className="px-5 pb-5 pt-4">
          <p className="font-display text-2xl font-bold leading-tight">{headline}</p>
          <p className="mt-0.5 text-sm text-white/55">
            {incident.location} · reported {elapsed}
          </p>
        </div>
      </header>

      {incident.notLive && (
        <div className="rounded-2xl border border-hazard bg-hazard-soft p-4 text-sm">
          <p>
            <b>This is the status when you sent the report.</b> To see live updates, open the link we emailed you to create
            your account — or sign in if you already linked this report.
          </p>
          <Link href={`/login?next=${encodeURIComponent(`/incidents/${incident.id}`)}`} className="mt-2 inline-flex font-bold text-signal">
            Sign in →
          </Link>
        </div>
      )}

      <section aria-labelledby="response-h">
        <h2 id="response-h" className="mb-2.5 text-[11px] font-bold uppercase tracking-[0.18em] text-ink-3">
          Response
        </h2>
        <ul className="space-y-2" aria-live="polite">
          <ServiceTracker icon="police" name="Police" status={incident.police_status} stages={STAGES.police} />
          <ServiceTracker
            icon="ambulance"
            name="Ambulance"
            status={incident.ambulance_status}
            stages={STAGES.ambulance}
            detail={incident.selected_ambulance}
          />
          <ServiceTracker
            icon="hospital"
            name="Hospital"
            status={incident.hospital_status}
            stages={STAGES.hospital}
            detail={
              incident.hospital
                ? `${incident.hospital.name} · ~${incident.hospital.distance_km.toFixed(1)} km away`
                : incident.hospital_status === "PENDING"
                  ? "Hospital assignment pending"
                  : incident.selected_hospital
            }
            pendingWhenNotRequired={incident.injury_reported}
          />
          <ServiceTracker icon="traffic" name="Traffic" status={incident.traffic_status} stages={STAGES.traffic} />
        </ul>
      </section>

      <section aria-labelledby="timeline-h">
        <h2 id="timeline-h" className="mb-2.5 text-[11px] font-bold uppercase tracking-[0.18em] text-ink-3">
          Timeline
        </h2>
        <Timeline events={incident.timeline ?? []} />
      </section>

      {/* The backend's witness view omits report details; show them only if this device has them. */}
      {(!incident.limited || incident.witnessDetails) && (
        <section aria-labelledby="details-h">
          <h2 id="details-h" className="mb-2.5 text-[11px] font-bold uppercase tracking-[0.18em] text-ink-3">
            Your report
          </h2>
          <AccidentSummary data={incident} title="Confirmed by you" />
        </section>
      )}

      <p className="text-center text-xs text-ink-3">
        {error ? (
          <span className="font-semibold text-signal">Connection issue — retrying… If someone is in danger, call 112.</span>
        ) : (
          <>Updates automatically · last checked {lastChecked ? new Date(lastChecked).toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" }) : "—"}</>
        )}
        <br />
        Prototype — responses are simulated. No real emergency service is contacted.
      </p>
    </main>
  );
}
