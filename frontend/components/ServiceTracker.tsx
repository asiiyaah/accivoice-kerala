"use client";

import Icon, { type IconName } from "./Icon";
import { useT } from "@/lib/i18n";

/** Ordered stages for each responder; index = progress. */
export const STAGES = {
  police: ["PENDING", "DISPATCHED", "ARRIVED"],
  // ARRIVED = at the scene; the journey ends when the patient is handed over at the hospital.
  ambulance: ["REQUESTED", "DISPATCHED", "EN_ROUTE", "ARRIVED", "TRANSPORTING", "AT_HOSPITAL"],
  hospital: ["PENDING", "NOTIFIED", "ACCEPTED"],
  traffic: ["BLOCKED", "DIVERSION_INITIATED", "NORMAL"],
} as const;


export default function ServiceTracker({
  icon,
  name,
  status,
  stages,
  detail,
  pendingWhenNotRequired,
}: {
  icon: IconName;
  name: string;
  status: string;
  stages: readonly string[];
  detail?: string | null;
  /** Hospital starts as NOT_REQUIRED until the ambulance is moving; show it as pending. */
  pendingWhenNotRequired?: boolean;
}) {
  const { t, status: statusText } = useT();
  const effective = status === "NOT_REQUIRED" && pendingWhenNotRequired ? "PENDING" : status;
  const off = effective === "NOT_REQUIRED";
  const idx = Math.max(0, stages.indexOf(effective));
  // Done = the last stage of this service (police on scene, patient at hospital, hospital accepted, traffic normal).
  const done = effective === stages[stages.length - 1];
  const moving = !off && !done && idx > 0;

  // Witness wording; English in staff areas (no language provider there).
  const label = off ? t("st.NOT_REQUIRED") : effective === "PENDING" ? t("st.WAITING") : statusText(effective);
  const tone = off ? "text-ink-3" : done ? "text-go" : moving ? "text-move" : "text-ink-2";
  const fill = done ? "bg-go" : "bg-move";

  return (
    <li className={`rounded-2xl border border-line bg-card p-4 ${off ? "opacity-55" : ""}`}>
      <div className="flex items-center gap-3">
        <span
          className={`relative grid h-10 w-10 shrink-0 place-items-center rounded-xl ${
            off ? "bg-paper-2 text-ink-3" : done ? "bg-go-soft text-go" : moving ? "bg-move-soft text-move" : "bg-paper-2 text-ink"
          }`}
        >
          <Icon name={icon} className="h-5 w-5" />
          {moving && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 animate-pulse rounded-full bg-move ring-2 ring-card" />}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-bold">{name}</p>
            <p className={`text-sm font-bold ${tone}`}>{label}</p>
          </div>
          {detail && <p className="truncate text-xs text-ink-3">{detail}</p>}
        </div>
      </div>
      {!off && (
        <div className="mt-3 flex gap-1" aria-hidden>
          {stages.slice(1).map((s, i) => (
            <span key={s} className={`h-1.5 flex-1 rounded-full ${i < idx ? fill : "bg-paper-2"}`} />
          ))}
        </div>
      )}
    </li>
  );
}
