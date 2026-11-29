"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import ReportHeader from "@/components/ReportHeader";
import { MIN_PASSWORD, USE_MOCK_AUTH, authApi } from "@/lib/auth";
import { supabaseAuth } from "@/lib/supabase-auth";

export default function ResetPasswordPage() {
  return (
    <Suspense>
      <ResetPassword />
    </Suspense>
  );
}

/** Landing page for the emailed reset link (Supabase recovery session). */
function ResetPassword() {
  const params = useSearchParams();
  const demoEmail = params.get("demo") ?? undefined;
  const [ready, setReady] = useState<"checking" | "ok" | "invalid">("checking");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (USE_MOCK_AUTH) return setReady(demoEmail ? "ok" : "invalid");
    // The Supabase client reads the recovery token from the URL and opens a session.
    let tries = 0;
    const check = async () => {
      const session = await supabaseAuth.getSession().catch(() => null);
      if (session) return setReady("ok");
      if (++tries < 6) setTimeout(check, 500);
      else setReady("invalid");
    };
    check();
  }, [demoEmail]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (password.length < MIN_PASSWORD) return setError(`Password must be at least ${MIN_PASSWORD} characters.`);
    if (password !== confirm) return setError("The two passwords don't match.");
    setBusy(true);
    setError(null);
    try {
      await authApi.completePasswordReset(password, demoEmail);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't update the password");
    } finally {
      setBusy(false);
    }
  }

  const input = "w-full rounded-xl border-2 border-line bg-card px-4 py-3 text-base outline-none focus:border-ink";
  return (
    <main className="flex flex-1 flex-col">
      <ReportHeader back={{ href: "/login", label: "Sign in" }} />
      <section className="mt-8 animate-rise">
        <h1 className="font-display text-[34px] font-bold leading-[1.05] tracking-tight">Choose a new password</h1>
        <div className="mt-6 rounded-3xl border border-line bg-card p-5">
          {done ? (
            <div className="space-y-3 text-sm" aria-live="polite">
              <p className="font-bold">Password updated</p>
              <p className="text-ink-2">Sign in with your new password.</p>
              <Link href="/login" className="inline-block rounded-xl bg-ink px-4 py-2.5 font-bold text-white">
                Sign in
              </Link>
            </div>
          ) : ready === "checking" ? (
            <p className="text-sm text-ink-3">Checking your reset link…</p>
          ) : ready === "invalid" ? (
            <div className="space-y-3 text-sm">
              <p className="font-bold">This link is invalid or has expired</p>
              <Link href="/forgot-password" className="font-bold text-signal underline">
                Send a new reset link
              </Link>
            </div>
          ) : (
            <form onSubmit={submit} noValidate className="space-y-4">
              <div>
                <label htmlFor="rp-new" className="mb-1.5 block text-sm font-bold">New password</label>
                <input id="rp-new" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={input} />
                <p className="mt-1 text-xs text-ink-3">At least {MIN_PASSWORD} characters.</p>
              </div>
              <div>
                <label htmlFor="rp-confirm" className="mb-1.5 block text-sm font-bold">Confirm new password</label>
                <input id="rp-confirm" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className={input} />
              </div>
              {error && <p role="alert" className="rounded-xl bg-signal-soft p-3 text-sm font-medium text-signal-deep">{error}</p>}
              <button type="submit" disabled={busy} className="w-full rounded-2xl bg-ink py-4 font-bold text-white disabled:opacity-60">
                {busy ? "Saving…" : "Save new password"}
              </button>
            </form>
          )}
        </div>
      </section>
    </main>
  );
}
