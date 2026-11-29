"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import DistrictSelect from "@/components/admin/DistrictSelect";
import { PageHeader } from "@/components/control/ui";
import { type Hospital, adminApi } from "@/lib/admin";
import { listIncidents } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { districtName } from "@/lib/districts";

export default function HospitalsPage() {
  const [list, setList] = useState<Hospital[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);
  const { user } = useAuth("admin");
  const stateAdmin = !user?.district;
  const [district, setDistrict] = useState("");
  // Deactivation needs a deliberate second step showing its impact.
  const [confirming, setConfirming] = useState<{ hospital: Hospital; activeIncidents: number } | null>(null);

  const load = (d = district) =>
    adminApi
      .listHospitals(d || null)
      .then((l) => (setList(l), setError(null)))
      .catch((e) => setError(e instanceof Error ? e.message : "Couldn't load hospitals"));
  useEffect(() => {
    load(district);
  }, [district]); // eslint-disable-line react-hooks/exhaustive-deps

  async function askDeactivate(h: Hospital) {
    setBusyId(h.id);
    try {
      const incidents = await listIncidents(h.district ?? null);
      const activeIncidents = incidents.filter(
        (i) => i.status !== "RESOLVED" && (i.selected_hospital === h.name || i.hospital?.name === h.name),
      ).length;
      setConfirming({ hospital: h, activeIncidents });
    } catch {
      setConfirming({ hospital: h, activeIncidents: -1 });
    } finally {
      setBusyId(null);
    }
  }

  async function toggle(h: Hospital) {
    setConfirming(null);
    setBusyId(h.id);
    try {
      const u = await adminApi.updateHospital(h.id, { active: !h.active });
      setList((l) => l?.map((x) => (x.id === u.id ? u : x)) ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't update");
    } finally {
      setBusyId(null);
    }
  }

  const rows = (list ?? []).filter((h) => !q.trim() || `${h.name} ${h.address}`.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <>
      <div className="-mx-4 md:-mx-8">
        <PageHeader
          eyebrow="Hospital management"
          title="Hospitals"
          right={
            <Link href="/admin/hospitals/new" className="rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-night">
              + Add hospital
            </Link>
          }
        />
      </div>

      <div className="mt-5 flex items-center gap-3">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search name or address…"
          aria-label="Search hospitals"
          className="w-full max-w-sm rounded-xl border border-night-line bg-night-2 px-3.5 py-2.5 text-sm outline-none placeholder:text-white/30 focus:border-white/60"
        />
        {stateAdmin && <DistrictSelect value={district} onChange={setDistrict} allLabel="All districts" label="Filter by district" />}
        {list && <span className="text-xs text-white/40">{list.filter((h) => h.active).length} active of {list.length}</span>}
      </div>
      {!stateAdmin && (
        <p className="mt-2 text-xs text-white/40">Showing {districtName(user?.district)} district only.</p>
      )}

      {confirming && (
        <div role="alertdialog" aria-label="Confirm deactivation" className="mt-4 rounded-2xl border border-signal/50 bg-signal/10 p-4 text-sm">
          <p className="font-bold text-red-200">Deactivate {confirming.hospital.name}?</p>
          <p className="mt-1 text-white/75">
            New incidents will be sent to other hospitals and its staff will be signed out.
            {confirming.activeIncidents > 0 && (
              <> <b className="text-white">{confirming.activeIncidents} active incident{confirming.activeIncidents > 1 ? "s are" : " is"} currently assigned to it.</b></>
            )}
            {confirming.activeIncidents === -1 && " (Couldn't check its current incidents.)"}
          </p>
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={() => toggle(confirming.hospital)} className="rounded-lg bg-signal px-3 py-1.5 text-xs font-bold text-white">
              Deactivate
            </button>
            <button type="button" onClick={() => setConfirming(null)} className="rounded-lg border border-night-line px-3 py-1.5 text-xs font-bold">
              Cancel
            </button>
          </div>
        </div>
      )}
      {error && <p role="alert" className="mt-4 rounded-xl border border-signal/40 bg-signal/10 p-3 text-sm text-red-200">{error}</p>}

      {list === null ? (
        <p className="mt-10 text-center text-sm text-white/40">Loading hospitals…</p>
      ) : rows.length === 0 ? (
        <p className="mt-10 rounded-2xl border border-dashed border-night-line p-8 text-center text-sm text-white/40">
          {list.length ? "No hospitals match." : "No hospitals yet — add the first one."}
        </p>
      ) : (
        <ul className="mt-4 grid gap-3 md:grid-cols-2">
          {rows.map((h) => (
            <li key={h.id} className={`rounded-2xl border border-night-line bg-night-2 p-4 ${h.active ? "" : "opacity-60"}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-display text-lg font-bold">{h.name}</p>
                  <p className="truncate text-xs text-white/50">{h.address || "No address"}</p>
                  <p className="mt-0.5 text-[11px] font-semibold text-sky-300">{districtName(h.district)} district</p>
                </div>
                <span
                  className={`shrink-0 rounded-md px-2 py-1 text-[10px] font-bold uppercase tracking-wider ${
                    h.active ? "bg-emerald-500/15 text-emerald-300" : "bg-white/10 text-white/50"
                  }`}
                >
                  {h.active ? "Active" : "Inactive"}
                </span>
              </div>
              <p className="mt-2 text-xs text-white/45">
                {h.latitude != null ? `${h.latitude.toFixed(4)}, ${h.longitude?.toFixed(4)}` : <span className="text-hazard">No location — not auto-assigned</span>}
                {" · "}
                {h.email ?? <span className="text-hazard">no alert email</span>}
              </p>
              <div className="mt-3 flex gap-2">
                <Link href={`/admin/hospitals/${h.id}`} className="rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-night">
                  Manage
                </Link>
                <button
                  type="button"
                  disabled={busyId === h.id}
                  onClick={() => (h.active ? askDeactivate(h) : toggle(h))}
                  className="rounded-lg border border-night-line px-3 py-1.5 text-xs font-bold text-white/80 hover:bg-white/5 disabled:opacity-40"
                >
                  {h.active ? "Deactivate" : "Activate"}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
