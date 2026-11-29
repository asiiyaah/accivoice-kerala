"use client";

import { useCallback, useEffect, useState } from "react";
import DistrictSelect from "@/components/admin/DistrictSelect";
import StateAdminOnly from "@/components/admin/StateAdminOnly";
import { PageHeader, Panel } from "@/components/control/ui";
import { type DistrictAdmin, STAFF_MIN_PASSWORD, adminApi } from "@/lib/admin";
import { isEmail } from "@/lib/auth";
import { DISTRICTS, districtName } from "@/lib/districts";

export default function DistrictAdminsPage() {
  return (
    <>
      <div className="-mx-4 md:-mx-8">
        <PageHeader eyebrow="Account management" title="District admins" />
      </div>
      <StateAdminOnly>
        <DistrictAdmins />
      </StateAdminOnly>
    </>
  );
}

function DistrictAdmins() {
  const [list, setList] = useState<DistrictAdmin[] | null>(null);
  const [filter, setFilter] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setList(await adminApi.listDistrictAdmins(filter || null));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load district admins");
      setList([]);
    }
  }, [filter]);
  useEffect(() => {
    load();
  }, [load]);

  const covered = new Set((list ?? []).filter((u) => u.isActive).map((u) => u.district));
  const uncovered = filter ? [] : DISTRICTS.filter((d) => !covered.has(d.code));

  return (
    <>
      {error && <p role="alert" className="mt-6 rounded-xl border border-signal/40 bg-signal/10 p-3 text-sm text-red-200">{error}</p>}
      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Panel title="District admins" right={<DistrictSelect value={filter} onChange={setFilter} allLabel="All districts" label="Filter by district" className="py-1.5 text-xs" />}>
          {list === null ? (
            <p className="text-sm text-white/40">Loading…</p>
          ) : list.length === 0 ? (
            <p className="text-sm text-white/45">No district admins{filter ? ` for ${districtName(filter)}` : ""} yet.</p>
          ) : (
            <ul className="space-y-2">
              {list.map((u) => (
                <AdminRow key={u.id} user={u} onChange={load} />
              ))}
            </ul>
          )}
          {uncovered.length > 0 && list !== null && (
            <p className="mt-4 text-xs text-hazard">
              No active district admin: {uncovered.map((d) => d.name).join(", ")}. The state admin covers these districts.
            </p>
          )}
        </Panel>

        <Panel title="Create district admin">
          <CreateAdmin onCreated={load} />
          <p className="mt-4 text-xs leading-relaxed text-white/40">
            District admins manage hospitals and hospital staff in their district and can view its incidents. They can&apos;t
            dispatch, accept patients, manage police accounts or see other districts.
          </p>
        </Panel>
      </div>
    </>
  );
}

function CreateAdmin({ onCreated }: { onCreated: () => void }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [district, setDistrict] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!name.trim()) return setError("Enter a name.");
    if (!isEmail(email)) return setError("Enter a valid email.");
    if (!district) return setError("Choose the district they will manage.");
    if (password.length < STAFF_MIN_PASSWORD) return setError(`Password must be at least ${STAFF_MIN_PASSWORD} characters.`);
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const u = await adminApi.createDistrictAdmin({ name, email, password, district });
      setDone(`${u.email} now manages ${districtName(u.district)}. They sign in at /login.`);
      setName("");
      setEmail("");
      setDistrict("");
      setPassword("");
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't create the account");
    } finally {
      setBusy(false);
    }
  }

  const input = "w-full rounded-xl border border-night-line bg-night px-3.5 py-2.5 text-sm outline-none focus:border-white/60";
  return (
    <form onSubmit={submit} noValidate className="space-y-3">
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" aria-label="Admin name" className={input} />
      <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" placeholder="Work email" aria-label="Admin email" className={input} />
      <DistrictSelect value={district} onChange={setDistrict} allLabel="Choose district…" label="District to manage" className="w-full" />
      <input
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        type="password"
        autoComplete="new-password"
        placeholder={`Temporary password (${STAFF_MIN_PASSWORD}+ characters)`}
        aria-label="Temporary password"
        className={input}
      />
      {error && <p role="alert" className="text-xs font-semibold text-red-300">{error}</p>}
      {done && <p className="text-xs text-emerald-300" aria-live="polite">{done}</p>}
      <button type="submit" disabled={busy} className="rounded-xl bg-white px-4 py-2 text-sm font-bold text-night disabled:opacity-40">
        {busy ? "Creating…" : "Create district admin"}
      </button>
    </form>
  );
}

function AdminRow({ user, onChange }: { user: DistrictAdmin; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const [panel, setPanel] = useState<null | "password" | "district">(null);
  const [pw, setPw] = useState("");
  const [moveTo, setMoveTo] = useState(user.district);
  const [msg, setMsg] = useState<string | null>(null);

  async function update(patch: { isActive?: boolean; password?: string; district?: string }) {
    setBusy(true);
    setMsg(null);
    try {
      await adminApi.updateDistrictAdmin(user, patch);
      setMsg(patch.password ? "Password updated." : null);
      setPanel(null);
      setPw("");
      onChange();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Update failed");
    } finally {
      setBusy(false);
    }
  }

  const small = "rounded-lg border border-night-line px-2.5 py-1 text-xs font-bold hover:bg-white/5 disabled:opacity-40";
  return (
    <li className={`rounded-xl border border-night-line p-3 text-sm ${user.isActive ? "" : "opacity-60"}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{user.name}</span>
          <span className="block truncate text-xs text-white/45">{user.email}</span>
        </span>
        <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-sky-300">{districtName(user.district)}</span>
        <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${user.isActive ? "bg-emerald-500/15 text-emerald-300" : "bg-white/10 text-white/50"}`}>
          {user.isActive ? "Active" : "Inactive"}
        </span>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => update({ isActive: !user.isActive })} className={small}>
          {user.isActive ? "Deactivate" : "Activate"}
        </button>
        <button type="button" onClick={() => setPanel(panel === "district" ? null : "district")} className={small}>
          Change district
        </button>
        <button type="button" onClick={() => setPanel(panel === "password" ? null : "password")} className={small}>
          Reset password
        </button>
      </div>
      {panel === "password" && (
        <div className="mt-2 flex gap-2">
          <input
            value={pw}
            onChange={(e) => setPw(e.target.value)}
            type="password"
            autoComplete="new-password"
            placeholder={`New password (${STAFF_MIN_PASSWORD}+)`}
            aria-label={`New password for ${user.email}`}
            className="flex-1 rounded-lg border border-night-line bg-night px-3 py-1.5 text-xs outline-none focus:border-white/60"
          />
          <button type="button" disabled={busy || pw.length < STAFF_MIN_PASSWORD} onClick={() => update({ password: pw })} className="rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-night disabled:opacity-40">
            Save
          </button>
        </div>
      )}
      {panel === "district" && (
        <div className="mt-2 flex gap-2">
          <DistrictSelect value={moveTo} onChange={setMoveTo} label={`New district for ${user.email}`} className="flex-1 py-1.5 text-xs" />
          <button
            type="button"
            disabled={busy || moveTo === user.district}
            onClick={() => update({ district: moveTo })}
            className="rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-night disabled:opacity-40"
          >
            Move
          </button>
        </div>
      )}
      {msg && <p className="mt-1.5 text-xs text-white/60" aria-live="polite">{msg}</p>}
    </li>
  );
}
