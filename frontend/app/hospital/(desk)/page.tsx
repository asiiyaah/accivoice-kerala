"use client";

import Link from "next/link";
import Icon from "@/components/Icon";
import { PageHeader, PriorityTag, StatusText } from "@/components/control/ui";
import { cap, timeAgo } from "@/lib/format";
import { distanceKm } from "@/lib/geo";
import { isActive, useIncidents, useMyHospital, useNow } from "@/lib/hooks";
import type { Incident } from "@/types/incident";

/** How far to look for unassigned injury reports. */
const NEARBY_KM = 15;

export default function HospitalDashboard() {
  const { data, error, updatedAt } = useIncidents();
  const { name, point } = useMyHospital();
  const now = useNow(15000);

  const all = data ?? [];
  const mine = all.filter((i) => i.selected_hospital === name && i.hospital_status !== "NOT_REQUIRED");
  const incoming = mine.filter((i) => isActive(i) && i.hospital_status === "NOTIFIED");
  const accepted = mine.filter((i) => isActive(i) && i.hospital_status === "ACCEPTED");
  const closed = mine.filter((i) => !isActive(i));
  const nearby = all
    .filter((i) => isActive(i) && i.injury_reported && i.hospital_status === "NOT_REQUIRED")
    .map((i) => ({
      i,
      km: point && i.latitude != null && i.longitude != null ? distanceKm(point, [i.latitude, i.longitude]) : null,
    }))
    .filter((x) => x.km === null || x.km <= NEARBY_KM)
    .sort((a, b) => (a.km ?? 99) - (b.km ?? 99));

  return (
    <>
      <div className="-mx-4 md:-mx-8">
        <PageHeader eyebrow="Incoming patients" title="Hospital dashboard" updatedAt={updatedAt} error={error} />
      </div>

      <div className="mt-6 grid grid-cols-3 gap-3">
        <Count label="Awaiting decision" value={incoming.length} tone={incoming.length ? "signal" : undefined} />
        <Count label="Accepted · active" value={accepted.length} tone={accepted.length ? "go" : undefined} />
        <Count label="Nearby, unassigned" value={nearby.length} tone={nearby.length ? "hazard" : undefined} />
      </div>

      {data === null ? (
        <p className="mt-10 text-center text-sm text-white/40">{error ?? "Loading incidents…"}</p>
      ) : (
        <>
          <Section title="Awaiting your decision" empty="No hospital requests right now." count={incoming.length}>
            {incoming.map((i) => (
              <Card key={i.id} incident={i} now={now} cta="Review & accept" urgent />
            ))}
          </Section>

          <Section title="Accepted — ambulance & arrival" empty="No accepted patients in transit." count={accepted.length}>
            {accepted.map((i) => (
              <Card key={i.id} incident={i} now={now} cta="Manage ambulance" />
            ))}
          </Section>

          <Section
            title={`Injury reports near you (≤ ${NEARBY_KM} km)`}
            hint="No hospital assigned yet — you can accept directly."
            empty="No unassigned injury reports nearby."
            count={nearby.length}
          >
            {nearby.map(({ i, km }) => (
              <Card key={i.id} incident={i} now={now} cta="View & accept" distance={km} />
            ))}
          </Section>

          {closed.length > 0 && (
            <Section title="Recently closed" empty="" count={closed.length}>
              {closed.slice(0, 6).map((i) => (
                <Card key={i.id} incident={i} now={now} cta="View" />
              ))}
            </Section>
          )}
        </>
      )}

      <p className="mt-10 text-center text-[11px] text-white/35">
        Simulation — injury information is as reported by the witness, not a medical assessment.
      </p>
    </>
  );
}

function Count({ label, value, tone }: { label: string; value: number; tone?: "signal" | "go" | "hazard" }) {
  const cls =
    tone === "signal"
      ? "border-signal/40 bg-signal/10 text-red-300"
      : tone === "go"
        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
        : tone === "hazard"
          ? "border-hazard/40 bg-hazard/10 text-hazard"
          : "border-night-line bg-night-2 text-white";
  return (
    <div className={`rounded-2xl border p-3 sm:p-4 ${cls}`}>
      <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-white/50 sm:text-[11px]">{label}</p>
      <p className="mt-1.5 font-mono text-3xl font-bold leading-none">{String(value).padStart(2, "0")}</p>
    </div>
  );
}

function Section({
  title,
  hint,
  empty,
  count,
  children,
}: {
  title: string;
  hint?: string;
  empty: string;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-8">
      <h2 className="text-[11px] font-bold uppercase tracking-[0.18em] text-white/50">
        {title} <span className="text-white/30">· {count}</span>
      </h2>
      {hint && <p className="mt-0.5 text-xs text-white/35">{hint}</p>}
      {count === 0 ? (
        <p className="mt-3 rounded-2xl border border-dashed border-night-line px-4 py-6 text-center text-sm text-white/35">{empty}</p>
      ) : (
        <ul className="mt-3 grid gap-3 md:grid-cols-2">{children}</ul>
      )}
    </section>
  );
}

function Card({
  incident: i,
  now,
  cta,
  urgent,
  distance,
}: {
  incident: Incident;
  now: number;
  cta: string;
  urgent?: boolean;
  distance?: number | null;
}) {
  const resolved = !isActive(i);
  return (
    <li>
      <Link
        href={`/hospital/incidents/${i.id}`}
        className={`block overflow-hidden rounded-2xl border bg-night-2 transition hover:bg-white/[0.04] ${
          urgent ? "border-signal/50" : "border-night-line"
        } ${resolved ? "opacity-55" : ""}`}
      >
        {urgent && <div className="hazard h-1" aria-hidden />}
        <div className="p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-sm font-bold text-hazard">{i.id}</span>
            <PriorityTag priority={i.priority} resolved={resolved} />
          </div>
          <p className="mt-1 font-display text-xl font-bold leading-tight">{i.location}</p>
          <p className="text-xs text-white/50">
            {i.vehicles.map(cap).join(" + ") || "Vehicles unknown"}
            {i.injury_reported && <span className="text-red-300"> · Injury reported</span>}
            {distance != null && <> · {distance.toFixed(1)} km away</>}
          </p>
          <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
            <div>
              <dt className="text-white/40">Ambulance</dt>
              <dd><StatusText status={i.ambulance_status} /></dd>
            </div>
            <div>
              <dt className="text-white/40">Police</dt>
              <dd><StatusText status={i.police_status} /></dd>
            </div>
          </dl>
        </div>
        <div className="flex items-center justify-between border-t border-night-line px-4 py-2.5 text-xs">
          <span className="text-white/40">Reported {timeAgo(i.created_at, now)}</span>
          <span className="inline-flex items-center gap-1 font-bold">
            {cta} <Icon name="arrow" className="h-3.5 w-3.5" />
          </span>
        </div>
      </Link>
    </li>
  );
}
