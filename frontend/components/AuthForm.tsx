"use client";

import Link from "next/link";
import { useT } from "@/lib/i18n";
import { useState } from "react";
import { DEMO_PASSWORD, MIN_PASSWORD, USE_MOCK_AUTH, isEmail, type Role, type User, useAuth } from "@/lib/auth";

type Mode = "login" | "register";

/**
 * Sign-in / create-account form shared by every role.
 * `role` limits which account type may sign in here; omit it on the shared /login,
 * where any account signs in and is routed to its own area.
 * Reporters can register; staff accounts (police/hospital/admin) are created by an admin.
 */
export default function AuthForm({
  role,
  tone = "light",
  initialMode = "login",
  initialEmail = "",
  demoEmail,
  onDone,
}: {
  role?: Role;
  tone?: "light" | "dark";
  initialMode?: Mode;
  initialEmail?: string;
  demoEmail?: string;
  onDone: (user: User) => void;
}) {
  const { login, register } = useAuth(role ?? "reporter");
  const { t } = useT(); // Malayalam only inside the witness area
  const canRegister = role === "reporter" || role === undefined;
  const [mode, setMode] = useState<Mode>(canRegister ? initialMode : "login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dark = tone === "dark";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!isEmail(email)) return setError(t("auth.errEmail"));
    if (!password) return setError(t("auth.errPassword"));
    if (mode === "register" && password.length < MIN_PASSWORD)
      return setError(t("auth.errShort", { n: MIN_PASSWORD }));
    setBusy(true);
    setError(null);
    try {
      const u = mode === "register" ? await register({ name, email, password }) : await login(email, password, role);
      onDone(u);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setBusy(false);
    }
  }

  const input = `w-full rounded-xl border-2 px-4 py-3 text-base outline-none transition ${
    dark
      ? "border-night-line bg-night text-white placeholder:text-white/25 focus:border-white/60"
      : "border-line bg-card placeholder:text-ink-3/60 focus:border-ink"
  }`;
  const label = `mb-1.5 block text-sm font-bold ${dark ? "text-white/80" : ""}`;

  return (
    <div>
      {canRegister && (
        <div role="tablist" className={`mb-5 grid grid-cols-2 rounded-xl p-1 text-sm font-bold ${dark ? "bg-night" : "bg-paper-2"}`}>
          {(["login", "register"] as Mode[]).map((m) => (
            <button
              key={m}
              role="tab"
              type="button"
              aria-selected={mode === m}
              onClick={() => {
                setMode(m);
                setError(null);
              }}
              className={`rounded-lg py-2 transition ${mode === m ? (dark ? "bg-white text-night" : "bg-card shadow-sm") : dark ? "text-white/50" : "text-ink-3"}`}
            >
              {m === "login" ? t("auth.login") : t("auth.register")}
            </button>
          ))}
        </div>
      )}

      <form onSubmit={submit} className="space-y-4" noValidate>
        {mode === "register" && (
          <div>
            <label className={label} htmlFor="auth-name">{t("auth.name")}</label>
            <input id="auth-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" className={input} />
          </div>
        )}
        <div>
          <label className={label} htmlFor="auth-email">{t("auth.email")}</label>
          <input
            id="auth-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={input}
          />
        </div>
        <div>
          <label className={label} htmlFor="auth-password">{t("auth.password")}</label>
          <input
            id="auth-password"
            type="password"
            autoComplete={mode === "register" ? "new-password" : "current-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={input}
          />
          {mode === "register" && <p className={`mt-1 text-xs ${dark ? "text-white/40" : "text-ink-3"}`}>{t("auth.minChars", { n: MIN_PASSWORD })}</p>}
          {mode === "login" && (
            <Link
              href={`/forgot-password${email ? `?email=${encodeURIComponent(email)}` : ""}`}
              className={`mt-1.5 inline-block text-xs font-semibold underline-offset-2 hover:underline ${dark ? "text-white/55" : "text-ink-2"}`}
            >
              {t("auth.forgot")}
            </Link>
          )}
        </div>

        {error && (
          <p role="alert" className={`rounded-xl p-3 text-sm font-medium ${dark ? "bg-signal/15 text-red-200" : "bg-signal-soft text-signal-deep"}`}>
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className={`w-full rounded-2xl py-4 text-base font-bold transition active:translate-y-px disabled:opacity-60 ${
            dark ? "bg-white text-night" : "bg-ink text-white"
          }`}
        >
          {busy ? t("auth.wait") : mode === "register" ? t("auth.register") : t("auth.login")}
        </button>
      </form>

      {demoEmail && (
        <button
          type="button"
          onClick={() => {
            setEmail(demoEmail);
            setPassword(DEMO_PASSWORD);
            setError(null);
          }}
          className={`mt-4 w-full rounded-xl border border-dashed px-3 py-2.5 text-left text-xs ${
            dark ? "border-night-line text-white/55 hover:text-white" : "border-line text-ink-3 hover:text-ink"
          }`}
        >
          <b>Demo account:</b> {demoEmail} / {DEMO_PASSWORD} — tap to fill
        </button>
      )}
      <p className={`mt-3 text-center text-[11px] ${dark ? "text-white/35" : "text-ink-3"}`}>
        {USE_MOCK_AUTH ? t("auth.demoNote") : t("auth.liveNote")}
      </p>
    </div>
  );
}
