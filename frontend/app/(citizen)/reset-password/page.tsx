"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import ReportHeader from "@/components/ReportHeader";
import { MIN_PASSWORD, USE_MOCK_AUTH, authApi } from "@/lib/auth";
import { useT } from "@/lib/i18n";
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
  const { t } = useT();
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
    if (password.length < MIN_PASSWORD) return setError(t("auth.errShort", { n: MIN_PASSWORD }));
    if (password !== confirm) return setError(t("pw.mismatch"));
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
      <ReportHeader back={{ href: "/login", label: t("common.signIn") }} />
      <section className="mt-8 animate-rise">
        <h1 className="font-display text-[34px] font-bold leading-[1.05] tracking-tight">{t("pw.chooseTitle")}</h1>
        <div className="mt-6 rounded-3xl border border-line bg-card p-5">
          {done ? (
            <div className="space-y-3 text-sm" aria-live="polite">
              <p className="font-bold">{t("pw.updated")}</p>
              <p className="text-ink-2">{t("pw.signInNew")}</p>
              <Link href="/login" className="inline-block rounded-xl bg-ink px-4 py-2.5 font-bold text-white">
                {t("common.signIn")}
              </Link>
            </div>
          ) : ready === "checking" ? (
            <p className="text-sm text-ink-3">{t("pw.checking")}</p>
          ) : ready === "invalid" ? (
            <div className="space-y-3 text-sm">
              <p className="font-bold">{t("pw.invalid")}</p>
              <Link href="/forgot-password" className="font-bold text-signal underline">
                {t("pw.sendNew")}
              </Link>
            </div>
          ) : (
            <form onSubmit={submit} noValidate className="space-y-4">
              <div>
                <label htmlFor="rp-new" className="mb-1.5 block text-sm font-bold">{t("acct.newPassword")}</label>
                <input id="rp-new" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={input} />
                <p className="mt-1 text-xs text-ink-3">{t("auth.minChars", { n: MIN_PASSWORD })}</p>
              </div>
              <div>
                <label htmlFor="rp-confirm" className="mb-1.5 block text-sm font-bold">{t("pw.confirm")}</label>
                <input id="rp-confirm" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className={input} />
              </div>
              {error && <p role="alert" className="rounded-xl bg-signal-soft p-3 text-sm font-medium text-signal-deep">{error}</p>}
              <button type="submit" disabled={busy} className="w-full rounded-2xl bg-ink py-4 font-bold text-white disabled:opacity-60">
                {busy ? t("pw.saving") : t("pw.save")}
              </button>
            </form>
          )}
        </div>
      </section>
    </main>
  );
}
