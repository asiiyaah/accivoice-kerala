"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { PageHeader, PriorityTag, StatusText } from "@/components/control/ui";
import { cap, clock, statusLabel, timeAgo } from "@/lib/format";
import { isActive, useIncidents, useNow } from "@/lib/hooks";
import type { Priority } from "@/types/incident";

type View = "active" | "resolved" | "all";
const PRIORITIES: (Priority | "ALL")[] = ["ALL", "CRITICAL", "HIGH", "MEDIUM"];
const RANK: Record<Priority, number> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2 };

export default function IncidentsPage() {
  return (
    <Suspense>
      <IncidentList />
    </Suspense>
  );
}

function IncidentList() {
  const router = useRouter();
  const params = useSearchParams();
  const view = (params.get("view") as View) || "active";
  const [priority, setPriority] = useState<Priority | "ALL">("ALL");
  const [q, setQ] = useState("");
  const { data, error, updatedAt } = useIncidents();
  const now = useNow(15000);

  const setView = (v: View) => router.replace(v === "active" ? "/control/incidents" : `/control/incidents?view=${v}`);

  const rows = (data ?? [])
    .filter((i) => (view === "all" ? true : view === "active" ? isActive(i) : !isActive(i)))
    .filter((i) => priority === "ALL" || i.priority === priority)
    .filter((i) => {
      const s = q.trim().toLowerCase();
      return !s || i.location.toLowerCase().includes(s) || i.id.toLowerCase().includes(s);
    })
    // Active view: most urgent first, then newest.
    .sort((a, b) =>
      view === "active"
        ? RANK[a.priority] - RANK[b.priority] || b.created_at.localeCompare(a.created_at)
        : b.created_at.localeCompare(a.created_at),
    );

  return (
    <>
      <PageHeader
        eyebrow="Incident management"
        title={view === "resolved" ? "Resolved incidents" : view === "all" ? "All incidents" : "Active incidents"}
        updatedAt={updatedAt}
        error={error}
      />

      <div className="px-8 py-6">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <Segmented
            value={view}
            onChange={setView}
            options={[
              ["active", "Active"],
              ["resolved", "Resolved"],
              ["all", "All"],
            ]}
          />
          <Segmented
            value={priority}
            onChange={setPriority}
            options={PRIORITIES.map((p) => [p, p === "ALL" ? "Any priority" : cap(p.toLowerCase())])}
          />
          <label className="ml-auto flex items-center gap-2 rounded-xl border border-night-line bg-night-2 px-3 py-2 text-sm">
            <span className="sr-only">Search</span>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search location or ID…"
              className="w-56 bg-transparent outline-none placeholder:text-white/30"
            />
          </label>
        </div>

        <div className="overflow-hidden rounded-2xl border border-night-line">
          <table className="w-full text-left text-sm">
            <thead className="bg-night-2 text-[11px] font-bold uppercase tracking-[0.12em] text-white/45">
              <tr>
                <th className="px-4 py-3">Incident</th>
                <th className="px-4 py-3">Location</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Police</th>
                <th className="px-4 py-3">Ambulance</th>
                <th className="px-4 py-3">Hospital</th>
                <th className="px-4 py-3">Traffic</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-night-line">
              {data === null ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-white/40">
                    {error ? error : "Loading incidents…"}
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-white/40">
                    {view === "active" ? "No active incidents. All clear." : "No incidents match these filters."}
                  </td>
                </tr>
              ) : (
                rows.map((i) => {
                  const resolved = !isActive(i);
                  const urgent = !resolved && i.priority !== "MEDIUM";
                  return (
                    <tr
                      key={i.id}
                      onClick={() => router.push(`/control/incidents/${i.id}`)}
                      className={`cursor-pointer transition hover:bg-white/5 ${urgent ? "bg-signal/[0.04]" : ""}`}
                    >
                      <td className={`px-4 py-3.5 ${urgent ? "border-l-2 border-signal" : "border-l-2 border-transparent"}`}>
                        <Link
                          href={`/control/incidents/${i.id}`}
                          onClick={(e) => e.stopPropagation()}
                          className="font-mono font-bold text-hazard hover:underline"
                        >
                          {i.id}
                        </Link>
                        <p className="text-[11px] text-white/40">
                          {clock(i.created_at)} · {timeAgo(i.created_at, now)}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-semibold">{i.location}</p>
                        <p className="text-[11px] text-white/45">
                          {i.vehicles.map(cap).join(" + ")}
                          {i.injury_reported && <span className="text-red-300"> · Injury</span>}
                          {i.road_blocked && " · Blocked"}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <PriorityTag priority={i.priority} resolved={resolved} />
                      </td>
                      <td className="px-4 py-3.5"><StatusText status={i.police_status} /></td>
                      <td className="px-4 py-3.5"><StatusText status={i.ambulance_status} /></td>
                      <td className="px-4 py-3.5"><StatusText status={i.hospital_status} /></td>
                      <td className="px-4 py-3.5"><StatusText status={i.traffic_status} /></td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`rounded-md px-2 py-1 text-[11px] font-bold uppercase tracking-wider ${
                            i.status === "RESOLVED"
                              ? "bg-emerald-500/15 text-emerald-300"
                              : i.status === "REPORTED"
                                ? "bg-hazard/15 text-hazard"
                                : "bg-sky-500/15 text-sky-300"
                          }`}
                        >
                          {statusLabel(i.status)}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function Segmented<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: [T, string][];
}) {
  return (
    <div className="flex rounded-xl border border-night-line bg-night-2 p-1 text-xs font-semibold">
      {options.map(([v, label]) => (
        <button
          key={v}
          type="button"
          aria-pressed={value === v}
          onClick={() => onChange(v)}
          className={`rounded-lg px-3 py-1.5 transition ${value === v ? "bg-white text-night" : "text-white/55 hover:text-white"}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
