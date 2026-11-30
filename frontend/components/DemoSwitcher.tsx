"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { DEMO_PASSWORD, useAuth } from "@/lib/auth";
import { useT } from "@/lib/i18n";
import Icon, { type IconName } from "./Icon";

/** One-click role switcher for evaluators (demo mode only): signs in with a demo account and opens it. */
const ROLES: { label: string; sub: string; email: string; to: string; icon: IconName }[] = [
  { label: "Police control room", sub: "police@demo.in", email: "police@demo.in", to: "/control", icon: "police" },
  { label: "Hospital desk · General Hospital", sub: "Kochi — gets Vyttila / MG Road reports", email: "general.hospital@demo.in", to: "/hospital", icon: "hospital" },
  { label: "Hospital desk · City Hospital", sub: "Kakkanad", email: "hospital@demo.in", to: "/hospital", icon: "hospital" },
  { label: "State admin", sub: "All 14 districts", email: "admin@demo.in", to: "/admin", icon: "console" },
  { label: "District admin · Ernakulam", sub: "Ernakulam only", email: "ekm.admin@demo.in", to: "/admin", icon: "console" },
];

export default function DemoSwitcher() {
  const { t } = useT();
  const router = useRouter();
  const { login } = useAuth("police"); // login() stores the session under the account's own role
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  async function go(r: (typeof ROLES)[number]) {
    setBusy(r.email);
    setError(null);
    try {
      await login(r.email, DEMO_PASSWORD);
      router.push(r.to);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't sign in");
      setBusy(null);
    }
  }

  return (
    <div ref={ref} className="relative hidden min-[400px]:block">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        title="Demo mode — try any role in one click"
        className="inline-flex items-center gap-1.5 rounded-full border border-line bg-card px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-ink-2 hover:border-ink/40"
      >
        <span className="h-1.5 w-1.5 rounded-full bg-go" />
        {t("common.demo")}
        <span aria-hidden className="text-[9px]">▾</span>
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-40 mt-2 w-72 overflow-hidden rounded-2xl border border-line bg-card shadow-[0_18px_40px_-12px_rgb(23_20_15/0.35)]">
          <p className="border-b border-line px-4 py-2.5 text-xs text-ink-3">
            <b className="text-ink">Try any role</b> — one click signs in with a demo account. Data is simulated and stays in
            this browser.
          </p>
          <ul>
            {ROLES.map((r) => (
              <li key={r.email}>
                <button
                  type="button"
                  role="menuitem"
                  disabled={busy !== null}
                  onClick={() => go(r)}
                  className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-paper disabled:opacity-60"
                >
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-paper-2 text-ink">
                    <Icon name={r.icon} className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-ink">{busy === r.email ? "Signing in…" : r.label}</span>
                    <span className="block truncate text-xs text-ink-3">{r.sub}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {error && <p className="px-4 pb-3 text-xs text-signal">{error}</p>}
        </div>
      )}
    </div>
  );
}
