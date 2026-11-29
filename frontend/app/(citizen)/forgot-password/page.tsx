"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import ReportHeader from "@/components/ReportHeader";
import { authApi, isEmail } from "@/lib/auth";

export default function ForgotPasswordPage() {
  return (
    <Suspense>
      <ForgotPassword />
    </Suspense>
  );
}

/** Works for every account type (reporter, police, hospital, admin). */
function ForgotPassword() {
  const params = useSearchParams();
  const [email, setEmail] = useState(params.get("email") ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<{ demoLink?: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!isEmail(email)) return setError("Enter a valid email address.");
    setBusy(true);
    setError(null);
    try {
      const r = await authApi.requestPasswordReset(email);
      setSent({ demoLink: r.simulatedLink });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't send the reset email");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex flex-1 flex-col">
      <ReportHeader back={{ href: "/login", label: "Sign in" }} />
      <section className="mt-8 animate-rise">
        <h1 className="font-display text-[34px] font-bold leading-[1.05] tracking-tight">Reset your password</h1>
        <p className="mt-1.5 text-ink-2">Enter your account email and we&apos;ll send a link to choose a new password.</p>

        <div className="mt-6 rounded-3xl border border-line bg-card p-5">
          {sent ? (
            <div aria-live="polite" className="space-y-3 text-sm">
              <p className="font-bold">Check your email</p>
              <p className="text-ink-2">
                If an account exists for <b className="text-ink">{email.trim().toLowerCase()}</b>, a reset link is on its way. It
                expires after a short time — use it on this device.
              </p>
              {sent.demoLink && (
                <p className="rounded-xl border border-dashed border-line p-3 text-xs text-ink-2">
                  <b>Demo mode:</b> no email is sent.{" "}
                  <Link href={sent.demoLink} className="font-bold text-signal underline">
                    Open the reset link
                  </Link>
                </p>
              )}
              <button type="button" onClick={() => setSent(null)} className="text-xs font-semibold text-ink-3 underline">
                Use a different email
              </button>
            </div>
          ) : (
            <form onSubmit={submit} noValidate className="space-y-4">
              <div>
                <label htmlFor="fp-email" className="mb-1.5 block text-sm font-bold">Email</label>
                <input
                  id="fp-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border-2 border-line bg-card px-4 py-3 text-base outline-none focus:border-ink"
                />
              </div>
              {error && <p role="alert" className="rounded-xl bg-signal-soft p-3 text-sm font-medium text-signal-deep">{error}</p>}
              <button type="submit" disabled={busy} className="w-full rounded-2xl bg-ink py-4 font-bold text-white disabled:opacity-60">
                {busy ? "Sending…" : "Send reset link"}
              </button>
            </form>
          )}
        </div>
        <p className="mt-4 text-center text-xs text-ink-3">
          Staff: if you no longer have access to your email, ask your administrator to reset your password.
        </p>
      </section>
    </main>
  );
}
