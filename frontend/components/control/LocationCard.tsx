import Icon from "@/components/Icon";
import type { Incident } from "@/types/incident";

/**
 * How exact the accident position is, for responders: GPS from the witness's phone (with
 * accuracy) or only the centre of the place they named — plus directions.
 */
export default function LocationCard({ incident: i }: { incident: Incident }) {
  const has = i.latitude != null && i.longitude != null;
  const acc = i.location_accuracy_m;
  const badge = !has
    ? { cls: "bg-signal/15 text-red-200", text: "No map position — use the witness's words or call them" }
    : i.location_source === "GPS"
      ? acc != null && acc > 150
        ? { cls: "bg-hazard/15 text-hazard", text: `GPS from the witness's phone · rough, ±${acc} m` }
        : { cls: "bg-emerald-500/15 text-emerald-300", text: `GPS from the witness's phone${acc != null ? ` · ±${acc} m` : ""}` }
      : i.location_source === "PLACE"
        ? { cls: "bg-hazard/15 text-hazard", text: `Approximate — centre of "${i.location}", from the witness's words` }
        : { cls: "bg-white/10 text-white/70", text: "Map position" };
  const directions = has
    ? `https://www.google.com/maps/dir/?api=1&destination=${i.latitude!.toFixed(6)},${i.longitude!.toFixed(6)}`
    : null;

  return (
    <section aria-label="Accident location" className="rounded-2xl border border-night-line bg-night-2 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 font-display text-lg font-bold">
            <Icon name="pin" className="h-4 w-4 shrink-0 text-signal" /> {i.location}
          </p>
          <p className={`mt-1.5 inline-block rounded-md px-2 py-1 text-xs font-semibold ${badge.cls}`}>{badge.text}</p>
        </div>
        {directions && (
          <a
            href={directions}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-sm font-bold text-night hover:bg-white/90"
          >
            <Icon name="arrow" className="h-4 w-4 -rotate-45" /> Directions
          </a>
        )}
      </div>
      {i.location_source === "GPS" && (
        <p className="mt-2 text-xs text-white/45">
          This is where the witness&apos;s phone was when they reported. Check their words for landmarks.
        </p>
      )}
    </section>
  );
}
