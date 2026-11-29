"use client";

import { useState } from "react";
import { STAFF_PASSWORD_MIN, type Role, authApi, useAuth } from "@/lib/auth";

/**
 * Shown instead of a staff console while the account is still on an admin-issued
 * temporary password. Nothing else in the console is reachable until it's changed.
 */
export default function ChangePasswordGate({ role }: { role: Role }) {
  const { user, logout, passwordChanged } = useAuth(role);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !user) return;
    if (password.length < STAFF_PASSWORD_MIN) return setError(`Use at least ${STAFF_PASSWORD_MIN} characters.`);
    if (password !== confirm) return setError("The two passwords don't match.");
    setBusy(true);
    setError(null);
    try {
      await authApi.changeOwnPassword(user, password);
      passwordChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't change the password");
      setBusy(false);
    }
  }

  const input =
    "w-full rounded-xl border-2 border-night-line bg-night px-4 py-3 text-base text-white outline-none focus:border-white/60";
  return (
    <main className="grid min-h-dvh place-items-center bg-night px-4 py-10 text-white">
      <div className="w-full max-w-sm">
        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-hazard">First sign-in</p>
        <h1 className="mt-2 font-display text-3xl font-bold">Choose your own password</h1>
        <p className="mt-2 text-sm text-white/60">
          Your account was set up by an administrator with a temporary password. Replace it before continuing — only
          you should know your password.
        </p>
        <form onSubmit={submit} noValidate className="mt-6 space-y-4 rounded-3xl border border-night-line bg-night-2 p-6">
          <p className="text-xs text-white/45">
            Signed in as <b className="text-white/80">{user?.email}</b>
          </p>
          <div>
            <label htmlFor="cp-new" className="mb-1.5 block text-sm font-bold text-white/80">New password</label>
            <input id="cp-new" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={input} />
            <p className="mt-1 text-xs text-white/40">At least {STAFF_PASSWORD_MIN} characters.</p>
          </div>
          <div>
            <label htmlFor="cp-confirm" className="mb-1.5 block text-sm font-bold text-white/80">Confirm new password</label>
            <input id="cp-confirm" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className={input} />
          </div>
          {error && <p role="alert" className="rounded-xl bg-signal/15 p-3 text-sm font-medium text-red-200">{error}</p>}
          <button type="submit" disabled={busy} className="w-full rounded-2xl bg-white py-3.5 font-bold text-night disabled:opacity-60">
            {busy ? "Saving…" : "Save and continue"}
          </button>
        </form>
        <button type="button" onClick={logout} className="mt-4 w-full text-center text-xs font-semibold text-white/50 hover:text-white">
          Sign out
        </button>
      </div>
    </main>
  );
}
