"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import Icon from "@/components/Icon";
import { PageHeader, Panel, PriorityTag, StatusText } from "@/components/control/ui";
import { type Hospital, adminApi } from "@/lib/admin";
import { timeAgo } from "@/lib/format";
import { isActive, useIncidents, useNow } from "@/lib/hooks";

export default function AdminOverview() {
  const { data: incidents, error, updatedAt } = useIncidents();
  const [hospitals, setHospitals] = useState<Hospital[] | null>(null);
  const [hError, setHError] = useState<string | null>(null);
  const now = useNow(15000);

  useEffect(() => {
    adminApi.listHospitals().then(setHospitals).catch((e) => setHError(e instanceof Error ? e.message : "Couldn't load hospitals"));
  }, []);

  const active = (incidents ?? []).filter(isActive);
  const awaiting = active.filter((i) => i.hospital_status === "NOTIFIED");
  const declined = active.filter((i) => i.hospital_status === "DECLINED");
  const unassigned = active.filter((i) => !i.selected_hospital && !["DECLINED"].includes(String(i.hospital_status)));
  const activeHospitals = (hospitals ?? []).filter((h) => h.active);
  // Hospitals that can't take part in automatic assignment or alerts.
  const attention = (hospitals ?? []).filter((h) => h.active && (h.latitude == null || !h.email));

  return (
    <>
      <div className="-mx-4 md:-mx-8">
        <PageHeader eyebrow="System overview" title="Admin dashboard" updatedAt={updatedAt} error={error} />
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Hospitals active" value={hospitals ? `${activeHospitals.length}/${hospitals.length}` : "—"} />
        <Stat label="Active incidents" value={active.length} />
        <Stat label="Awaiting hospital" value={awaiting.length} tone={awaiting.length ? "hazard" : undefined} />
        <Stat label="Declined / unassigned" value={declined.length + unassigned.length} tone={declined.length + unassigned.length ? "signal" : undefined} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_360px]">
        <Panel title="Active incidents" bodyClassName="max-h-[520px] overflow-y-auto">
          {incidents === null ? (
            <p className="p-6 text-center text-sm text-white/40">{error ?? "Loading…"}</p>
          ) : active.length === 0 ? (
            <p className="p-6 text-center text-sm text-white/40">No active incidents.</p>
          ) : (
            <ul className="divide-y divide-night-line">
              {active.map((i) => (
                <li key={i.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 text-sm">
                  <span className="w-24 font-mono font-bold text-hazard">{i.id}</span>
                  <span className="min-w-0 flex-1 truncate font-semibold">{i.location}</span>
                  <PriorityTag priority={i.priority} />
                  <span className="w-48 truncate text-xs text-white/55">{i.selected_hospital ?? "No hospital"}</span>
                  <StatusText status={String(i.hospital_status)} />
                  <span className="w-20 text-right text-[11px] text-white/35">{timeAgo(i.created_at, now)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <div className="space-y-6">
          <Panel
            title="Hospitals needing attention"
            right={<Link href="/admin/hospitals" className="text-xs font-semibold text-white/60 hover:text-white">Manage</Link>}
          >
            {hError ? (
              <p className="text-sm text-red-200">{hError}</p>
            ) : hospitals === null ? (
              <p className="text-sm text-white/40">Loading…</p>
            ) : attention.length === 0 ? (
              <p className="text-sm text-white/50">All active hospitals have a location and an alert email.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {attention.map((h) => (
                  <li key={h.id}>
                    <Link href={`/admin/hospitals/${h.id}`} className="block rounded-xl border border-night-line p-3 hover:bg-white/5">
                      <span className="font-semibold">{h.name}</span>
                      <span className="block text-xs text-hazard">
                        {[h.latitude == null && "No location — never auto-assigned", !h.email && "No alert email"].filter(Boolean).join(" · ")}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Link
            href="/admin/hospitals/new"
            className="flex items-center justify-center gap-2 rounded-2xl bg-white py-3 text-sm font-bold text-night"
          >
            <Icon name="hospital" className="h-4 w-4" /> Add hospital
          </Link>
        </div>
      </div>
    </>
  );
}

function Stat({ label, value, tone }: { label: string; value: number | string; tone?: "signal" | "hazard" }) {
  return (
    <div
      className={`rounded-2xl border p-4 ${
        tone === "signal" ? "border-signal/40 bg-signal/10" : tone === "hazard" ? "border-hazard/40 bg-hazard/10" : "border-night-line bg-night-2"
      }`}
    >
      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/50">{label}</p>
      <p className={`mt-2 font-mono text-3xl font-bold leading-none ${tone === "signal" ? "text-red-300" : tone === "hazard" ? "text-hazard" : ""}`}>
        {typeof value === "number" ? String(value).padStart(2, "0") : value}
      </p>
    </div>
  );
}
