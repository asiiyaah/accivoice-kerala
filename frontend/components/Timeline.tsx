import type { TimelineEvent } from "@/types/incident";

const fmt = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

export default function Timeline({ events }: { events: TimelineEvent[] }) {
  if (!events.length) return <p className="text-sm text-slate-500">No updates yet.</p>;

  const sorted = [...events].sort((a, b) => a.time.localeCompare(b.time));
  return (
    <ol className="relative space-y-4 border-l-2 border-slate-200 pl-5">
      {sorted.map((e, i) => (
        <li key={`${e.time}-${i}`} className="relative">
          <span
            className={`absolute -left-[27px] top-1.5 h-3 w-3 rounded-full ring-4 ring-slate-50 ${
              i === sorted.length - 1 ? "bg-red-600" : "bg-slate-400"
            }`}
            aria-hidden
          />
          <p className="text-xs font-medium text-slate-500">{fmt(e.time)}</p>
          <p className="font-semibold">{e.event}</p>
        </li>
      ))}
    </ol>
  );
}
