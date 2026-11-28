import type { AccidentAnalysis, Priority } from "@/types/incident";

const VEHICLE_ICON: Record<string, string> = {
  bike: "🏍️",
  scooter: "🛵",
  car: "🚗",
  bus: "🚌",
  lorry: "🚚",
  truck: "🚚",
  auto: "🛺",
  pedestrian: "🚶",
  bicycle: "🚲",
};

export const PRIORITY_STYLE: Record<Priority, { dot: string; chip: string; label: string }> = {
  CRITICAL: { dot: "🟣", chip: "bg-purple-100 text-purple-800 ring-purple-300", label: "CRITICAL priority" },
  HIGH: { dot: "🔴", chip: "bg-red-100 text-red-800 ring-red-300", label: "HIGH priority" },
  MEDIUM: { dot: "🟠", chip: "bg-amber-100 text-amber-800 ring-amber-300", label: "MEDIUM priority" },
};

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

type Data = Pick<AccidentAnalysis, "location" | "vehicles" | "injury_reported" | "road_blocked" | "priority">;

/** "Here's what I understood" — big, scannable rows; missing facts are flagged, not guessed. */
export default function AccidentSummary({ data }: { data: Data }) {
  const p = PRIORITY_STYLE[data.priority] ?? PRIORITY_STYLE.MEDIUM;
  const vehicles = data.vehicles.length
    ? data.vehicles.map((v) => `${VEHICLE_ICON[v.toLowerCase()] ?? "🚘"} ${cap(v)}`).join("  +  ")
    : null;

  return (
    <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl bg-white shadow-sm">
      <Row icon="📍" label="Location" value={data.location} missing="Location not understood" />
      <Row icon="🚗" label="Vehicles" value={vehicles} missing="Vehicles not mentioned" />
      <Row
        icon="🩹"
        label="Injury"
        value={data.injury_reported ? "Injury reported" : "No injury reported"}
        tone={data.injury_reported ? "alert" : undefined}
      />
      <Row
        icon="🚧"
        label="Road"
        value={data.road_blocked ? "Road blocked" : "Road not blocked"}
        tone={data.road_blocked ? "alert" : undefined}
      />
      <li className="flex items-center justify-between gap-3 px-4 py-4">
        <span className="text-sm font-medium text-slate-500">Reported urgency</span>
        <span className={`rounded-full px-3 py-1 text-sm font-bold ring-1 ${p.chip}`}>
          {p.dot} {p.label}
        </span>
      </li>
    </ul>
  );
}

function Row({
  icon,
  label,
  value,
  missing,
  tone,
}: {
  icon: string;
  label: string;
  value: string | null;
  missing?: string;
  tone?: "alert";
}) {
  return (
    <li className="flex items-center gap-4 px-4 py-4">
      <span className="text-2xl" aria-hidden>{icon}</span>
      <div className="min-w-0">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
        {value ? (
          <p className={`text-lg font-bold ${tone === "alert" ? "text-red-700" : "text-slate-900"}`}>{value}</p>
        ) : (
          <p className="text-lg font-semibold text-amber-700">⚠️ {missing}</p>
        )}
      </div>
    </li>
  );
}
