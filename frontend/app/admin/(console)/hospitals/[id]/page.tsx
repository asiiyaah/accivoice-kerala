"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import HospitalForm from "@/components/admin/HospitalForm";
import Icon from "@/components/Icon";
import { PageHeader, Panel } from "@/components/control/ui";
import { type Hospital, type HospitalUser, STAFF_MIN_PASSWORD, adminApi } from "@/lib/admin";
import { USE_MOCK } from "@/lib/api";
import { isEmail } from "@/lib/auth";

export default function HospitalDetail() {
  const { id } = useParams<{ id: string }>();
  const hospitalId = Number(id);
  const [hospital, setHospital] = useState<Hospital | null>(null);
  const [users, setUsers] = useState<HospitalUser[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadUsers = useCallback((h: Hospital) => adminApi.listHospitalUsers(h).then(setUsers), []);

  useEffect(() => {
    adminApi
      .getHospital(hospitalId)
      .then((h) => {
        setHospital(h);
        return loadUsers(h);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Couldn't load hospital"));
  }, [hospitalId, loadUsers]);

  return (
    <>
      <div className="-mx-4 md:-mx-8">
        <PageHeader
          eyebrow={
            <Link href="/admin/hospitals" className="inline-flex items-center gap-1.5 hover:text-white">
              <Icon name="back" className="h-3.5 w-3.5" /> Hospitals
            </Link>
          }
          title={hospital?.name ?? (error ? "Hospital" : "Loading…")}
        />
      </div>

      {error && <p role="alert" className="mt-6 rounded-xl border border-signal/40 bg-signal/10 p-3 text-sm text-red-200">{error}</p>}

      {hospital && (
        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <Panel title="Hospital details">
            <HospitalForm
              key={hospital.updated_at}
              initial={hospital}
              submitLabel="Save changes"
              onSubmit={async (input) => setHospital(await adminApi.updateHospital(hospital.id, input))}
            />
          </Panel>

          <Panel title="Hospital users">
            <StaffSection hospital={hospital} users={users} onChange={() => loadUsers(hospital)} />
          </Panel>
        </div>
      )}
    </>
  );
}

function StaffSection({
  hospital,
  users,
  onChange,
}: {
  hospital: Hospital;
  users: HospitalUser[] | null;
  onChange: () => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<string | null>(null);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!name.trim()) return setError("Enter a name.");
    if (!isEmail(email)) return setError("Enter a valid email.");
    if (password.length < STAFF_MIN_PASSWORD) return setError(`Password must be at least ${STAFF_MIN_PASSWORD} characters.`);
    setBusy(true);
    setError(null);
    setCreated(null);
    try {
      const u = await adminApi.createHospitalUser(hospital, { name, email, password });
      setCreated(`${u.email} can now sign in at the hospital desk.`);
      setName("");
      setEmail("");
      setPassword("");
      onChange();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't create the user");
    } finally {
      setBusy(false);
    }
  }

  const input = "w-full rounded-xl border border-night-line bg-night px-3.5 py-2.5 text-sm outline-none focus:border-white/60";

  return (
    <div className="space-y-5">
      {!USE_MOCK && (
        <p className="rounded-xl bg-white/[0.03] p-3 text-xs text-white/50">
          The server can&apos;t list existing staff yet, so only accounts created from this browser are shown here.
        </p>
      )}

      {users === null ? (
        <p className="text-sm text-white/40">Loading…</p>
      ) : users.length === 0 ? (
        <p className="text-sm text-white/45">No hospital users{USE_MOCK ? "" : " created here"} yet.</p>
      ) : (
        <ul className="space-y-2">
          {users.map((u) => (
            <StaffRow key={u.id} user={u} onChange={onChange} />
          ))}
        </ul>
      )}

      <form onSubmit={create} noValidate className="space-y-3 rounded-2xl border border-night-line p-4">
        <p className="text-sm font-bold">Create hospital user</p>
        {!hospital.active && <p className="text-xs text-hazard">Activate the hospital before adding users.</p>}
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name (e.g. Emergency Desk)" aria-label="Name" className={input} />
        <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" placeholder="Email" aria-label="Email" className={input} />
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
        {created && <p className="text-xs text-emerald-300" aria-live="polite">{created}</p>}
        <button type="submit" disabled={busy || !hospital.active} className="rounded-xl bg-white px-4 py-2 text-sm font-bold text-night disabled:opacity-40">
          {busy ? "Creating…" : "Create user"}
        </button>
      </form>
    </div>
  );
}

function StaffRow({ user, onChange }: { user: HospitalUser; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [pw, setPw] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  async function update(patch: { isActive?: boolean; password?: string }) {
    setBusy(true);
    setMsg(null);
    try {
      await adminApi.updateHospitalUser(user, patch);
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
            aria-label="New password"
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
