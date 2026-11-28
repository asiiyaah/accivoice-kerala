"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import Icon, { type IconName } from "@/components/Icon";
import { USE_MOCK } from "@/lib/api";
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

export default function Sidebar() {
  return (
    <aside className="sticky top-0 flex h-dvh w-60 shrink-0 flex-col border-r border-night-line bg-[#0b0a08] px-4 py-6">
      <Link href="/control" className="flex items-center gap-2.5 px-1">
        <span className="grid h-9 w-9 place-items-center rounded-[10px] bg-signal text-white">
          <Icon name="mic" className="h-5 w-5" strokeWidth={2.2} />
        </span>
        <span className="leading-none">
          <span className="block font-display text-[19px] font-bold tracking-tight">AcciVoice</span>
          <span className="mt-0.5 block text-[10px] font-bold uppercase tracking-[0.22em] text-white/40">Control room</span>
        </span>
      </Link>

      <Suspense>
        <Nav />
      </Suspense>

      <div className="mt-auto space-y-3">
        <Link
          href="/"
          target="_blank"
          className="flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-semibold text-white/60 hover:bg-white/5 hover:text-white"
        >
          Witness app <Icon name="arrow" className="h-4 w-4 -rotate-45" />
        </Link>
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
    </aside>
  );
}
