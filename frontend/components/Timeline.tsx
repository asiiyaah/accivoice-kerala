"use client";

import { useT } from "@/lib/i18n";
import type { TimelineEvent } from "@/types/incident";

const fmt = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

/** Newest event first; the latest one is highlighted. */
export default function Timeline({ events }: { events: TimelineEvent[] }) {
  const { t, event } = useT();
  if (!events.length) return <p className="text-sm text-ink-3">{t("track.noUpdates")}</p>;

  // Stable sort oldest→newest, then reverse, so same-time events keep their order.
  const sorted = [...events].sort((a, b) => a.time.localeCompare(b.time)).reverse();
  return (
    <ol className="rounded-2xl border border-line bg-card px-4 py-2">
      {sorted.map((e, i) => (
        <li key={`${e.time}-${e.event}`} className="relative flex gap-3 py-2.5">
          <div className="flex w-3 flex-col items-center">
            <span
              className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${
                i === 0 ? "bg-signal ring-4 ring-signal-soft" : "bg-line"
              }`}
              aria-hidden
            />
            {i < sorted.length - 1 && <span className="mt-1 w-px flex-1 bg-line" aria-hidden />}
          </div>
          <div className="flex flex-1 items-baseline justify-between gap-3">
            <p className={`text-sm ${i === 0 ? "font-bold text-ink" : "font-medium text-ink-2"}`}>{event(e.event)}</p>
            <time dateTime={e.time} className="shrink-0 font-mono text-[11px] text-ink-3">
              {fmt(e.time)}
            </time>
          </div>
        </li>
      ))}
    </ol>
  );
}
