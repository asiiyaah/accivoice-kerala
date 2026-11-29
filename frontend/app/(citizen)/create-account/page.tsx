"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import AuthForm from "@/components/AuthForm";
import ReportHeader from "@/components/ReportHeader";
import { useT } from "@/lib/i18n";
import { MIN_PASSWORD, useAuth } from "@/lib/auth";

/**
 * Landing page for the tracking email: /create-account#claim_token=…
 * The token is in the URL fragment so it never reaches server logs. Claiming links
 * the guest report to a reporter account (creating one if needed).
 */
export default function CreateAccount() {
  const { t } = useT();
  const router = useRouter();
  const { user, ready, claim } = useAuth("reporter");
  const [token, setToken] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = new URLSearchParams(window.location.hash.slice(1)).get("claim_token");
    setToken(t);
    // Drop the token from the address bar once read.
    if (t) history.replaceState(null, "", window.location.pathname);
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!token || busy) return;
    if (!user) {
      if (!name.trim()) return setError(t("acct.errName"));
      if (password.length < MIN_PASSWORD) return setError(`Password must be at least ${MIN_PASSWORD} characters.`);
    }
    setBusy(true);
    setError(null);
    try {
      await claim(user ? { claimToken: token } : { claimToken: token, name, password });
      router.replace("/reporter");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't link your report");
      setBusy(false);
    }
  }

  const input = "w-full rounded-xl border-2 border-line bg-card px-4 py-3 text-base outline-none focus:border-ink";

  return (
    <main className="flex flex-1 flex-col">
      <ReportHeader back={{ href: "/", label: t("common.home") }} />
      <section className="mt-8 animate-rise">
        <h1 className="font-display text-[34px] font-bold leading-[1.05] tracking-tight">
          {token ? t("acct.trackReport") : t("acct.create")}
        </h1>
        <p className="mt-1.5 text-ink-2">
          {token
            ? user
              ? t("acct.addToAccount", { email: user.email })
              : t("acct.follow")
            : t("acct.keepTrack")}
        </p>

        <div className="mt-6 rounded-3xl border border-line bg-card p-5">
          {!ready ? null : token ? (
            <form onSubmit={submit} className="space-y-4" noValidate>
              {!user && (
                <>
                  <div>
                    <label className="mb-1.5 block text-sm font-bold" htmlFor="claim-name">{t("auth.name")}</label>
                    <input id="claim-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" className={input} />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-sm font-bold" htmlFor="claim-password">{t("acct.newPassword")}</label>
                    <input
                      id="claim-password"
                      type="password"
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className={input}
                    />
                    <p className="mt-1 text-xs text-ink-3">{t("acct.emailFromReport", { n: MIN_PASSWORD })}</p>
                  </div>
                </>
              )}
              {error && <p role="alert" className="rounded-xl bg-signal-soft p-3 text-sm font-medium text-signal-deep">{error}</p>}
              <button type="submit" disabled={busy} className="w-full rounded-2xl bg-ink py-4 font-bold text-white disabled:opacity-60">
                {busy ? t("auth.wait") : user ? t("acct.addToMine") : t("acct.createTrack")}
              </button>
              {!user && (
                <p className="text-center text-xs text-ink-3">
                  {t("acct.haveAccount")}{" "}
                  <Link href="/login" className="font-bold text-ink underline">
                    {t("common.signIn")}
                  </Link>{" "}
                  {t("acct.thenOpen")}
                </p>
              )}
            </form>
          ) : (
            <AuthForm role="reporter" initialMode="register" onDone={() => router.replace("/reporter")} />
          )}
        </div>
      </section>
    </main>
  );
}
