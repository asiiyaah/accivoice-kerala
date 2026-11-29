"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import ReportHeader from "@/components/ReportHeader";
import { authApi, isEmail } from "@/lib/auth";
import { useT } from "@/lib/i18n";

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
  const { t } = useT();
  const [email, setEmail] = useState(params.get("email") ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<{ demoLink?: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!isEmail(email)) return setError(t("auth.errEmail"));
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
      <ReportHeader back={{ href: "/login", label: t("common.signIn") }} />
      <section className="mt-8 animate-rise">
        <h1 className="font-display text-[34px] font-bold leading-[1.05] tracking-tight">{t("pw.resetTitle")}</h1>
        <p className="mt-1.5 text-ink-2">{t("pw.resetSub")}</p>

        <div className="mt-6 rounded-3xl border border-line bg-card p-5">
          {sent ? (
            <div aria-live="polite" className="space-y-3 text-sm">
              <p className="font-bold">{t("pw.checkEmail")}</p>
              <p className="text-ink-2">
                {t("pw.ifExists", { email: email.trim().toLowerCase() })}
              </p>
              {sent.demoLink && (
                <p className="rounded-xl border border-dashed border-line p-3 text-xs text-ink-2">
                  <b>{t("pw.demo")}</b>{" "}
                  <Link href={sent.demoLink} className="font-bold text-signal underline">
                    {t("pw.openLink")}
                  </Link>
                </p>
              )}
              <button type="button" onClick={() => setSent(null)} className="text-xs font-semibold text-ink-3 underline">
                {t("pw.otherEmail")}
              </button>
            </div>
          ) : (
            <form onSubmit={submit} noValidate className="space-y-4">
              <div>
                <label htmlFor="fp-email" className="mb-1.5 block text-sm font-bold">{t("auth.email")}</label>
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
                {busy ? t("pw.sending") : t("pw.send")}
              </button>
            </form>
          )}
        </div>
        <p className="mt-4 text-center text-xs text-ink-3">
          {t("pw.staffNote")}
        </p>
      </section>
    </main>
  );
}
