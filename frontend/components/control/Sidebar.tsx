"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import Icon, { type IconName } from "@/components/Icon";
import { USE_MOCK } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useIncidents } from "@/lib/hooks";
import { resetMockData } from "@/lib/mock";

function Nav() {
  const path = usePathname();
  const view = useSearchParams().get("view");
  const { data } = useIncidents();
  const active = data?.filter((i) => i.status !== "RESOLVED").length;
  const waiting = data?.filter((i) => i.status === "REPORTED").length ?? 0;

  const items: { href: string; label: string; icon: IconName; on: boolean; badge?: number }[] = [
    { href: "/control", label: "Overview", icon: "pin", on: path === "/control" },
    {
      href: "/control/incidents",
      label: "Incidents",
      icon: "block",
      on: path.startsWith("/control/incidents") && view !== "resolved",
      badge: active,
    },
    {
      href: "/control/incidents?view=resolved",
      label: "Resolved",
      icon: "check",
      on: path === "/control/incidents" && view === "resolved",
    },
  ];

  return (
    <>
      <nav className="mt-8 space-y-1" aria-label="Control room">
        {items.map((it) => (
          <Link
            key={it.label}
            href={it.href}
            aria-current={it.on ? "page" : undefined}
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
              it.on ? "bg-white text-night" : "text-white/60 hover:bg-white/5 hover:text-white"
            }`}
          >
            <Icon name={it.icon} className="h-4 w-4" />
            <span className="flex-1">{it.label}</span>
            {!!it.badge && (
              <span className={`rounded-md px-1.5 font-mono text-[11px] ${it.on ? "bg-night text-white" : "bg-white/10"}`}>
                {it.badge}
              </span>
            )}
          </Link>
        ))}
      </nav>
      {waiting > 0 && (
        <Link
          href="/control/incidents"
          className="mt-4 flex items-center gap-2 rounded-xl border border-signal/40 bg-signal/10 px-3 py-2.5 text-xs font-bold text-red-200"
        >
          <span className="h-2 w-2 animate-pulse rounded-full bg-signal" />
          {waiting} awaiting first response
        </Link>
      )}
    </>
  );
}

function Brand() {
  return (
    <Link href="/control" className="flex items-center gap-2.5 px-1">
      <span className="grid h-9 w-9 place-items-center rounded-[10px] bg-signal text-white">
        <Icon name="mic" className="h-5 w-5" strokeWidth={2.2} />
      </span>
      <span className="leading-none">
        <span className="block font-display text-[19px] font-bold tracking-tight">AcciVoice</span>
        <span className="mt-0.5 block text-[10px] font-bold uppercase tracking-[0.22em] text-white/40">Police control</span>
      </span>
    </Link>
  );
}

function Footer() {
  const { user, logout } = useAuth("police");
  const router = useRouter();
  return (
    <div className="mt-auto space-y-3 pt-6">
      <div className="space-y-0.5">
        <Link
          href="/"
          target="_blank"
          className="flex items-center justify-between rounded-xl px-3 py-2 text-sm font-semibold text-white/60 hover:bg-white/5 hover:text-white"
        >
          Witness app <Icon name="arrow" className="h-4 w-4 -rotate-45" />
        </Link>
        <Link
          href="/hospital"
          target="_blank"
          className="flex items-center justify-between rounded-xl px-3 py-2 text-sm font-semibold text-white/60 hover:bg-white/5 hover:text-white"
        >
          Hospital desk <Icon name="arrow" className="h-4 w-4 -rotate-45" />
        </Link>
      </div>
      {user && (
        <div className="flex items-center gap-3 rounded-xl border border-night-line px-3 py-2.5">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/10">
            <Icon name="police" className="h-4 w-4" />
          </span>
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate text-sm font-semibold">{user.name}</span>
            <span className="block truncate text-[11px] text-white/40">{user.email}</span>
          </span>
          <button
            type="button"
            onClick={() => {
              logout();
              router.replace("/control/login");
            }}
            className="rounded-lg px-2 py-1 text-xs font-bold text-white/60 hover:bg-white/5 hover:text-white"
          >
            Log out
          </button>
        </div>
      )}
      <div className="overflow-hidden rounded-xl border border-hazard/30 bg-hazard/5">
        <div className="hazard h-1.5" aria-hidden />
        <div className="space-y-2 p-3 text-[11px] leading-relaxed text-white/60">
          <p>
            <b className="text-hazard">SIMULATION.</b> Prototype only — no real police, ambulance or
            hospital is contacted.
          </p>
          {USE_MOCK && (
            <button
              type="button"
              onClick={() => {
                if (confirm("Reset all demo incidents?")) {
                  resetMockData();
                  location.reload();
                }
              }}
              className="font-semibold text-white/70 underline underline-offset-2 hover:text-white"
            >
              Reset demo data
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Desktop: fixed sidebar. Tablet/phone: top bar with a slide-out drawer. */
export default function Sidebar() {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-night-line bg-[#0b0a08] px-4 py-6 lg:flex">
        <Brand />
        <Suspense>
          <Nav />
        </Suspense>
        <Footer />
      </aside>

      <div className="sticky top-0 z-[1100] flex items-center justify-between border-b border-night-line bg-[#0b0a08]/95 px-4 py-3 backdrop-blur lg:hidden">
        <Brand />
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open menu"
          aria-expanded={open}
          className="grid h-10 w-10 place-items-center rounded-xl border border-night-line"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>
      </div>

      {open && (
        <div className="fixed inset-0 z-[1200] lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Close menu" onClick={() => setOpen(false)} className="absolute inset-0 bg-black/60" />
          <aside className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] animate-rise flex-col overflow-y-auto border-r border-night-line bg-[#0b0a08] px-4 py-6">
            <div className="flex items-center justify-between">
              <Brand />
              <button type="button" onClick={() => setOpen(false)} aria-label="Close menu" className="px-2 text-2xl leading-none text-white/60">
                ×
              </button>
            </div>
            <Suspense>
              <Nav />
            </Suspense>
            <Footer />
          </aside>
        </div>
      )}
    </>
  );
}
