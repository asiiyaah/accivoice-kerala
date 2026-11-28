"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import AccidentSummary from "@/components/AccidentSummary";
import BackLink from "@/components/BackLink";
import StatusBadge from "@/components/StatusBadge";
import Timeline from "@/components/Timeline";
import { getIncident } from "@/lib/api";
import type { Incident } from "@/types/incident";

const POLL_MS = 4000;

export default function IncidentStatus() {
  const { id } = useParams<{ id: string }>();
  const [incident, setIncident] = useState<Incident | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const data = await getIncident(id);
        if (!alive) return;
        setIncident(data);
        setError(null);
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
        <BackLink href="/" label="Home" />
        <div className="flex flex-1 items-center justify-center text-slate-500">
          {error ? <p role="alert" className="text-red-700">{error}</p> : <p>Loading {id}…</p>}
        </div>
      </main>
    );
  }

  const resolved = incident.status === "RESOLVED";
  const services = [
    { icon: "👮", name: "Police", status: incident.police_status, detail: null },
    { icon: "🚑", name: "Ambulance", status: incident.ambulance_status, detail: incident.selected_ambulance },
    { icon: "🏥", name: "Hospital", status: incident.hospital_status, detail: incident.selected_hospital },
    { icon: "🚧", name: "Traffic", status: incident.traffic_status, detail: null },
  ];

  return (
    <main className="flex flex-1 flex-col gap-5">
      <BackLink href="/" label="Home" />

      <header
        className={`rounded-2xl p-5 text-white shadow-lg ${resolved ? "bg-green-600" : "bg-slate-900"}`}
        aria-live="polite"
      >
        <p className="text-sm opacity-80">Incident</p>
        <p className="font-mono text-3xl font-black tracking-wider">{incident.id}</p>
        <div className="mt-2 flex items-center gap-2 text-sm">
          {!resolved && <span className="h-2 w-2 animate-pulse rounded-full bg-red-400" aria-hidden />}
          <span className="font-semibold">
            {resolved ? "✅ Resolved" : incident.status === "REPORTED" ? "Waiting for responders" : "Response in progress"}
          </span>
        </div>
      </header>

      <section aria-labelledby="response-h">
        <h2 id="response-h" className="mb-2 text-sm font-bold uppercase tracking-wide text-slate-500">
          Response
        </h2>
        <ul className="grid grid-cols-2 gap-3" aria-live="polite">
          {services.map((s) => (
            <li key={s.name} className="rounded-2xl bg-white p-4 shadow-sm">
              <p className="text-2xl" aria-hidden>{s.icon}</p>
              <p className="font-bold">{s.name}</p>
              <div className="mt-1"><StatusBadge status={s.status} /></div>
              {s.detail && <p className="mt-1 truncate text-xs text-slate-500">{s.detail}</p>}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="details-h">
        <h2 id="details-h" className="mb-2 text-sm font-bold uppercase tracking-wide text-slate-500">
          What you reported
        </h2>
        <AccidentSummary data={incident} />
      </section>

      <section aria-labelledby="timeline-h" className="pb-4">
        <h2 id="timeline-h" className="mb-3 text-sm font-bold uppercase tracking-wide text-slate-500">
          Timeline
        </h2>
        <Timeline events={incident.timeline ?? []} />
      </section>

      {error && <p className="text-center text-xs text-amber-700">Connection issue — retrying…</p>}
    </main>
  );
}
