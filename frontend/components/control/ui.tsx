"use client";

import Icon, { type IconName } from "@/components/Icon";
import { clock, statusLabel } from "@/lib/format";
import { useNow } from "@/lib/hooks";
import type { Incident, Priority } from "@/types/incident";

/** Priority = colour + text + shape, never colour alone. */
const PRIORITY: Record<Priority, { cls: string; mark: string }> = {
  CRITICAL: { cls: "bg-purple-500/15 text-purple-300 ring-purple-400/40", mark: "▲▲" },
  HIGH: { cls: "bg-signal/15 text-red-300 ring-signal/40", mark: "▲" },
  MEDIUM: { cls: "bg-hazard/15 text-hazard ring-hazard/40", mark: "●" },
  LOW: { cls: "bg-white/5 text-white/60 ring-white/20", mark: "○" },
};

export function PriorityTag({ priority, resolved }: { priority: Priority; resolved?: boolean }) {
  const p = PRIORITY[priority] ?? PRIORITY.MEDIUM;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ring-1 ${
        resolved ? "bg-white/5 text-white/40 ring-white/10" : p.cls
      }`}
    >
      <span aria-hidden className="text-[8px]">{p.mark}</span>
      {priority}
    </span>
  );
}

/** Tone for any response status. */
export function statusTone(s: string): "off" | "wait" | "move" | "done" {
  if (s === "NOT_REQUIRED") return "off";
  if (["ARRIVED", "ACCEPTED", "NORMAL", "RESOLVED", "AT_HOSPITAL"].includes(s)) return "done";
  if (["PENDING", "REQUESTED", "REPORTED", "BLOCKED"].includes(s)) return "wait";
  return "move";
}

const TONE_CLS = {
  off: "text-white/30",
  wait: "text-hazard",
  move: "text-sky-300",
  done: "text-emerald-400",
};
const DOT_CLS = {
  off: "bg-white/15",
  wait: "bg-hazard",
  move: "bg-sky-400",
  done: "bg-emerald-400",
};

export function StatusText({ status, className = "" }: { status: string; className?: string }) {
  const t = statusTone(status);
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${TONE_CLS[t]} ${className}`}>
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${DOT_CLS[t]}`} aria-hidden />
      {status === "NOT_REQUIRED" ? "—" : statusLabel(status)}
    </span>
  );
}

const SERVICES: { key: keyof Incident; icon: IconName; label: string }[] = [
  { key: "police_status", icon: "police", label: "Police" },
  { key: "ambulance_status", icon: "ambulance", label: "Ambulance" },
  { key: "hospital_status", icon: "hospital", label: "Hospital" },
  { key: "traffic_status", icon: "traffic", label: "Traffic" },
];

/** Four compact icons coloured by response state. */
export function ResponseStrip({ incident }: { incident: Incident }) {
  return (
    <div className="flex gap-1">
      {SERVICES.map((s) => {
        const status = String(incident[s.key]);
        const t = statusTone(status);
        return (
          <span
            key={s.label}
            title={`${s.label}: ${statusLabel(status)}`}
            className={`grid h-6 w-6 place-items-center rounded-md bg-white/5 ${TONE_CLS[t]}`}
          >
            <Icon name={s.icon} className="h-3.5 w-3.5" />
            <span className="sr-only">{`${s.label}: ${statusLabel(status)}`}</span>
          </span>
        );
      })}
    </div>
  );
}

export function PageHeader({
  title,
  eyebrow,
  updatedAt,
  error,
  right,
}: {
  title: React.ReactNode;
  eyebrow?: React.ReactNode;
  updatedAt?: number | null;
  error?: string | null;
  right?: React.ReactNode;
}) {
  const now = useNow();
  const secs = updatedAt ? Math.floor((now - updatedAt) / 1000) : null;
  const stale = secs !== null && secs > 15;
  return (
    <header className="flex flex-wrap items-end justify-between gap-4 border-b border-night-line px-4 pb-5 pt-5 md:px-8 md:pt-6">
      <div>
        {eyebrow && <div className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-white/40">{eyebrow}</div>}
        <h1 className="font-display text-2xl font-bold tracking-tight md:text-3xl">{title}</h1>
      </div>
      <div className="flex items-center gap-4">
        <div className="text-right text-xs">
          <p className="font-mono text-base font-bold text-white/85">{clock(new Date(now).toISOString())}</p>
          {/* Pages that don't poll (updatedAt omitted) show no live status. */}
          {(updatedAt !== undefined || error) && (
            <p className={error || stale ? "font-semibold text-hazard" : "text-white/40"}>
              {error ? "Connection issue — retrying" : secs === null ? "Connecting…" : stale ? `Stale · updated ${secs}s ago` : "Live · auto-refresh"}
            </p>
          )}
        </div>
        {right}
      </div>
    </header>
  );
}

export function Panel({
  title,
  right,
  children,
  className = "",
  bodyClassName = "p-5",
}: {
  title?: React.ReactNode;
  right?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={`overflow-hidden rounded-2xl border border-night-line bg-night-2 ${className}`}>
      {title && (
        <div className="flex items-center justify-between border-b border-night-line px-5 py-3">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.18em] text-white/50">{title}</h2>
          {right}
        </div>
      )}
      {/* relative: keeps absolutely-positioned children (e.g. sr-only labels) inside a scrolling body,
          so they can't stretch the page below the dark shell. */}
      <div className={`relative ${bodyClassName}`}>{children}</div>
    </section>
  );
}
