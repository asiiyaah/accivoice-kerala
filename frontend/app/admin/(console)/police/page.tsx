"use client";

import { useCallback, useEffect, useState } from "react";
import StateAdminOnly from "@/components/admin/StateAdminOnly";
import { PageHeader, Panel } from "@/components/control/ui";
import { type PoliceUser, PoliceAdminUnavailableError, STAFF_MIN_PASSWORD, adminApi } from "@/lib/admin";
import { isEmail } from "@/lib/auth";

/**
 * Police officer accounts. There is deliberately no public police sign-up:
 * the admin creates each officer, who then signs in at /control/login.
 */
export default function PoliceOfficersPage() {
  return (
    <StateAdminOnly>
      <PoliceOfficers />
    </StateAdminOnly>
  );
}

function PoliceOfficers() {
  const [users, setUsers] = useState<PoliceUser[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [q, setQ] = useState("");

  const load = useCallback(async () => {
    try {
      setUsers(await adminApi.listPoliceUsers());
      setError(null);
    } catch (e) {
      if (e instanceof PoliceAdminUnavailableError) setUnavailable(true);
      else setError(e instanceof Error ? e.message : "Couldn't load police accounts");
      setUsers([]);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const rows = (users ?? []).filter((u) => !q.trim() || `${u.name} ${u.email}`.toLowerCase().includes(q.trim().toLowerCase()));
  const active = (users ?? []).filter((u) => u.isActive).length;

  return (
    <>
      <div className="-mx-4 md:-mx-8">
        <PageHeader eyebrow="Account management" title="Police officers" />
      </div>

      {unavailable && (
        <div role="status" className="mt-6 rounded-2xl border border-hazard/40 bg-hazard/10 p-4 text-sm text-white/80">
          <p className="font-bold text-hazard">Not available on the server yet</p>
          <p className="mt-1">
            The backend can&apos;t create or list police accounts yet. Until it can, officers use the seeded police account.
            Backend needed: <code className="text-white">GET/POST /api/admin/police-users</code> and{" "}
            <code className="text-white">PATCH /api/admin/police-users/&#123;id&#125;</code>.
          </p>
        </div>
      )}
      {error && <p role="alert" className="mt-6 rounded-xl border border-signal/40 bg-signal/10 p-3 text-sm text-red-200">{error}</p>}

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Panel
          title="Officers"
          right={users && !unavailable ? <span className="text-[11px] text-white/40">{active} active of {users.length}</span> : undefined}
        >
          {!unavailable && (
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search name or email…"
              aria-label="Search officers"
              className="mb-4 w-full rounded-xl border border-night-line bg-night px-3.5 py-2.5 text-sm outline-none placeholder:text-white/30 focus:border-white/60"
            />
          )}
          {users === null ? (
            <p className="text-sm text-white/40">Loading…</p>
          ) : unavailable ? (
            <p className="text-sm text-white/45">Officer list unavailable.</p>
          ) : rows.length === 0 ? (
            <p className="text-sm text-white/45">{users.length ? "No officers match." : "No police accounts yet — create the first one."}</p>
          ) : (
            <ul className="space-y-2">
              {rows.map((u) => (
                <OfficerRow key={u.id} user={u} onChange={load} />
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Create police account">
          <CreateOfficer disabled={unavailable} onCreated={load} />
          <p className="mt-4 text-xs leading-relaxed text-white/40">
            There&apos;s no public police sign-up — only admins create officer accounts. Share the temporary password
            securely; the officer signs in at <span className="text-white/70">/control/login</span>.
          </p>
        </Panel>
      </div>
    </>
  );
}

function CreateOfficer({ disabled, onCreated }: { disabled: boolean; onCreated: () => void }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || disabled) return;
    if (!name.trim()) return setError("Enter the officer's name.");
    if (!isEmail(email)) return setError("Enter a valid email.");
    if (password.length < STAFF_MIN_PASSWORD) return setError(`Password must be at least ${STAFF_MIN_PASSWORD} characters.`);
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const u = await adminApi.createPoliceUser({ name, email, password });
      setDone(`${u.email} can now sign in to the control room.`);
      setName("");
      setEmail("");
      setPassword("");
      onCreated();
    } catch (err) {
      setError(err instanceof PoliceAdminUnavailableError ? err.message : err instanceof Error ? err.message : "Couldn't create the account");
    } finally {
      setBusy(false);
    }
  }

  const input = "w-full rounded-xl border border-night-line bg-night px-3.5 py-2.5 text-sm outline-none focus:border-white/60 disabled:opacity-50";
  return (
    <form onSubmit={submit} noValidate className="space-y-3">
      <input value={name} onChange={(e) => setName(e.target.value)} disabled={disabled} placeholder="Name (e.g. SI Anil Kumar)" aria-label="Officer name" className={input} />
      <input value={email} onChange={(e) => setEmail(e.target.value)} disabled={disabled} type="email" placeholder="Work email" aria-label="Officer email" className={input} />
      <input
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        disabled={disabled}
        type="password"
        autoComplete="new-password"
        placeholder={`Temporary password (${STAFF_MIN_PASSWORD}+ characters)`}
        aria-label="Temporary password"
        className={input}
      />
      {error && <p role="alert" className="text-xs font-semibold text-red-300">{error}</p>}
      {done && <p className="text-xs text-emerald-300" aria-live="polite">{done}</p>}
      <button type="submit" disabled={busy || disabled} className="rounded-xl bg-white px-4 py-2 text-sm font-bold text-night disabled:opacity-40">
        {busy ? "Creating…" : "Create account"}
      </button>
    </form>
  );
}

function OfficerRow({ user, onChange }: { user: PoliceUser; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [pw, setPw] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  async function update(patch: { isActive?: boolean; password?: string }) {
    setBusy(true);
    setMsg(null);
    try {
      await adminApi.updatePoliceUser(user, patch);
      setMsg(patch.password ? "Password updated." : null);
      setResetting(false);
      setPw("");
      onChange();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Update failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className={`rounded-xl border border-night-line p-3 text-sm ${user.isActive ? "" : "opacity-60"}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{user.name}</span>
          <span className="block truncate text-xs text-white/45">{user.email}</span>
        </span>
        <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${user.isActive ? "bg-emerald-500/15 text-emerald-300" : "bg-white/10 text-white/50"}`}>
          {user.isActive ? "Active" : "Inactive"}
        </span>
        <button
          type="button"
          disabled={busy}
          onClick={() => update({ isActive: !user.isActive })}
          className="rounded-lg border border-night-line px-2.5 py-1 text-xs font-bold hover:bg-white/5 disabled:opacity-40"
        >
          {user.isActive ? "Deactivate" : "Activate"}
        </button>
        <button
          type="button"
          onClick={() => setResetting((r) => !r)}
          className="rounded-lg border border-night-line px-2.5 py-1 text-xs font-bold hover:bg-white/5"
        >
          Reset password
        </button>
      </div>
      {resetting && (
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
          <button
            type="button"
            disabled={busy || pw.length < STAFF_MIN_PASSWORD}
            onClick={() => update({ password: pw })}
            className="rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-night disabled:opacity-40"
          >
            Save
          </button>
        </div>
      )}
      {msg && <p className="mt-1.5 text-xs text-white/60" aria-live="polite">{msg}</p>}
    </li>
  );
}
