"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Icon from "@/components/Icon";
import LiveMap from "@/components/control/Map";
import { VerificationChip } from "@/components/control/VerificationPanel";
import { PageHeader, Panel, PriorityTag, ResponseStrip } from "@/components/control/ui";
import { cap, timeAgo } from "@/lib/format";
import { isActive, useFacilities, useIncidents, useNow } from "@/lib/hooks";
import type { Incident } from "@/types/incident";

export default function Overview() {
  const router = useRouter();
  const { data, error, updatedAt } = useIncidents();
  const now = useNow(15000);
  const fresh = useNewIncidentAlert(data);
  const facilities = useFacilities();

  const incidents = data ?? [];
  const active = incidents.filter(isActive);
  const urgent = active.filter((i) => (i.priority === "HIGH" || i.priority === "CRITICAL"));
  const awaiting = active.filter((i) => i.police_status === "PENDING");
  const busyUnits = new Set(
    active.filter((i) => i.ambulance_status !== "AT_HOSPITAL").map((i) => i.selected_ambulance).filter(Boolean),
  );
  const units = facilities.filter((f) => f.type === "ambulance");
  const today = new Date().toDateString();
  const resolvedToday = incidents.filter((i) => i.status === "RESOLVED" && new Date(i.updated_at).toDateString() === today);

  return (
    <>
      <PageHeader eyebrow="Ernakulam district" title="Operations overview" updatedAt={updatedAt} error={error} />

      <div className="space-y-6 px-4 py-5 md:px-8 md:py-6">
        {fresh && (
          <Link
            href={`/control/incidents/${fresh.id}`}
            role="alert"
            className="flex animate-rise items-center gap-4 overflow-hidden rounded-2xl border border-signal/50 bg-signal/10 pr-5"
          >
            <span className="hazard w-3 self-stretch" aria-hidden />
            <span className="h-3 w-3 animate-pulse rounded-full bg-signal" />
            <span className="flex-1 py-4">
              <span className="block text-xs font-bold uppercase tracking-[0.16em] text-red-300">New incident</span>
              <span className="font-display text-base font-bold sm:text-xl">
                {fresh.id} · {fresh.location}
              </span>
            </span>
            <span className="hidden sm:inline"><PriorityTag priority={fresh.priority} /></span>
            <span className="inline-flex items-center gap-1 text-sm font-bold">
              Open <Icon name="arrow" className="h-4 w-4" />
            </span>
          </Link>
        )}

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5 [&>*:last-child]:col-span-2 sm:[&>*:last-child]:col-span-1">
          <Metric label="Active incidents" value={active.length} />
          <Metric label="High / critical" value={urgent.length} tone={urgent.length ? "signal" : undefined} />
          <Metric label="Awaiting police" value={awaiting.length} tone={awaiting.length ? "hazard" : undefined} />
          <Metric label="Ambulances free" value={`${units.length - busyUnits.size}/${units.length}`} hint="Simulated fleet" />
          <Metric label="Resolved today" value={resolvedToday.length} />
        </div>

        <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
          <Panel
            title="Live map"
            bodyClassName="relative h-[340px] md:h-[460px] xl:h-[560px]"
            right={
              <div className="hidden gap-3 text-[11px] text-white/50 sm:flex">
                <Legend c="bg-signal" t="Incident" round />
                <Legend c="bg-go" t="Hospital" />
                <Legend c="bg-move" t="Ambulance" />
                <Legend c="bg-slate-600" t="Police" />
              </div>
            }
          >
            <LiveMap incidents={incidents} onSelect={(id) => router.push(`/control/incidents/${id}`)} />
          </Panel>

          <Panel
            title="Incident feed"
            right={
              <Link href="/control/incidents" className="text-xs font-semibold text-white/60 hover:text-white">
                View all
              </Link>
            }
            bodyClassName="max-h-[480px] overflow-y-auto xl:max-h-[560px]"
          >
            {data === null ? (
              <FeedSkeleton />
            ) : incidents.length === 0 ? (
              <p className="p-6 text-center text-sm text-white/40">No incidents reported yet.</p>
            ) : (
              <ul className="divide-y divide-night-line">
                {incidents.map((i) => (
                  <FeedItem key={i.id} incident={i} now={now} highlight={i.id === fresh?.id} />
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}

function FeedItem({ incident: i, now, highlight }: { incident: Incident; now: number; highlight: boolean }) {
  const resolved = i.status === "RESOLVED";
  return (
    <li>
      <Link
        href={`/control/incidents/${i.id}`}
        className={`block px-5 py-4 transition hover:bg-white/5 ${highlight ? "bg-signal/10" : ""} ${resolved ? "opacity-50" : ""}`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-sm font-bold text-hazard">{i.id}</span>
          <span className="flex items-center gap-1.5">
            {i.verification_status === "PENDING" && <VerificationChip status="PENDING" />}
            <PriorityTag priority={i.priority} resolved={resolved} />
          </span>
        </div>
        <p className="mt-1.5 font-display text-lg font-bold leading-tight">{i.location}</p>
        <p className="mt-0.5 text-xs text-white/50">
          {i.vehicles.map(cap).join(" + ") || "Vehicles unknown"}
          {i.injury_reported && <span className="text-red-300"> · Injury reported</span>}
          {i.road_blocked && " · Road blocked"}
        </p>
        <div className="mt-3 flex items-center justify-between">
          <ResponseStrip incident={i} />
          <span className="text-[11px] text-white/40">{resolved ? "Resolved" : timeAgo(i.created_at, now)}</span>
        </div>
      </Link>
    </li>
  );
}

function Metric({
  label,
  value,
  tone,
  hint,
}: {
  label: string;
  value: number | string;
  tone?: "signal" | "hazard";
  hint?: string;
}) {
  return (
    <div
      className={`rounded-2xl border p-4 ${
        tone === "signal"
          ? "border-signal/40 bg-signal/10"
          : tone === "hazard"
            ? "border-hazard/40 bg-hazard/10"
            : "border-night-line bg-night-2"
      }`}
    >
      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/50">{label}</p>
      <p
        className={`mt-2 font-mono text-3xl font-bold leading-none md:text-4xl ${
          tone === "signal" ? "text-red-300" : tone === "hazard" ? "text-hazard" : ""
        }`}
      >
        {typeof value === "number" ? String(value).padStart(2, "0") : value}
      </p>
      {hint && <p className="mt-1.5 text-[11px] text-white/35">{hint}</p>}
    </div>
  );
}

function Legend({ c, t, round }: { c: string; t: string; round?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`h-2.5 w-2.5 ${round ? "rounded-full" : "rounded-[3px]"} ${c}`} />
      {t}
    </span>
  );
}

function FeedSkeleton() {
  return (
    <ul className="divide-y divide-night-line" aria-label="Loading">
      {[0, 1, 2].map((k) => (
        <li key={k} className="space-y-2 px-5 py-4">
          <div className="h-3 w-20 animate-pulse rounded bg-white/10" />
          <div className="h-5 w-40 animate-pulse rounded bg-white/10" />
          <div className="h-3 w-32 animate-pulse rounded bg-white/5" />
        </li>
      ))}
    </ul>
  );
}

/** Returns an incident that appeared since the page loaded (for the alert banner). */
function useNewIncidentAlert(data: Incident[] | null) {
  const seen = useRef<Set<string> | null>(null);
  const [fresh, setFresh] = useState<Incident | null>(null);
  useEffect(() => {
    if (!data) return;
    if (!seen.current) {
      seen.current = new Set(data.map((i) => i.id));
      return;
    }
    const added = data.find((i) => !seen.current!.has(i.id));
    data.forEach((i) => seen.current!.add(i.id));
    if (added) setFresh(added);
  }, [data]);
  return fresh;
}
