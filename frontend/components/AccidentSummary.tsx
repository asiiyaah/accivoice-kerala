"use client";

import type { AccidentAnalysis, Priority } from "@/types/incident";
import { type StringKey, useT } from "@/lib/i18n";
import Icon from "./Icon";

const PRIORITY: Record<Priority, { cls: string; label: string }> = {
  CRITICAL: { cls: "bg-ink text-hazard", label: "Critical" },
  HIGH: { cls: "bg-signal text-white", label: "High" },
  MEDIUM: { cls: "bg-hazard text-ink", label: "Medium" },
  LOW: { cls: "bg-paper-2 text-ink-2", label: "Low" },
};

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

type Data = Pick<AccidentAnalysis, "location" | "vehicles" | "injury_reported" | "road_blocked" | "priority"> &
  Partial<Pick<AccidentAnalysis, "missing_fields" | "uncertain_fields">>;

/**
 * The accident as an incident "ticket" — large, scannable facts.
 * Missing facts are flagged rather than guessed.
 */
export default function AccidentSummary({ data, title }: { data: Data; title?: string }) {
  const { t, vehicle } = useT();
  const p = PRIORITY[data.priority] ?? PRIORITY.MEDIUM;
  const heading = title ?? t("sum.draft");
  const missing = new Set<string>(data.missing_fields ?? []);
  const unclear = new Set<string>(data.uncertain_fields ?? []);
  const state = (f: string): FactState => (unclear.has(f) ? "unclear" : missing.has(f) ? "missing" : "known");

  return (
    <article className="overflow-hidden rounded-2xl border border-line bg-card shadow-[0_1px_0_rgb(0_0_0/0.04),0_12px_30px_-20px_rgb(23_20_15/0.35)]">
      <div className="hazard h-2" aria-hidden />

      <header className="flex items-center justify-between px-5 pt-4">
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-3">{heading}</p>
        <p className={`rounded-md px-2 py-1 text-[11px] font-bold uppercase tracking-[0.12em] ${p.cls}`}>
          {t(`prio.${data.priority in PRIORITY ? data.priority : "MEDIUM"}` as StringKey)}
        </p>
      </header>

      <div className="px-5 pb-5 pt-3">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-ink-3">
          <Icon name="pin" className="h-3.5 w-3.5" /> {t("sum.location")}
        </p>
        {data.location ? (
          <p className="mt-1 font-display text-[28px] font-bold leading-tight tracking-tight">{data.location}</p>
        ) : (
          <p className="mt-1 font-display text-2xl font-bold leading-tight text-signal">{t("sum.notUnderstood")}</p>
        )}
      </div>

      <div className="perforation h-3 bg-paper-2/60" aria-hidden />

      <div className="space-y-4 px-5 py-5">
        <div>
          <p className="flex items-center gap-1.5 text-xs font-semibold text-ink-3">
            <Icon name="car" className="h-3.5 w-3.5" /> {t("sum.vehicles")}
          </p>
          {data.vehicles.length ? (
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {data.vehicles.map((v) => (
                <li key={v} className="rounded-lg border border-ink/15 bg-paper px-3 py-1.5 text-sm font-bold">
                  {vehicle(v)}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-sm font-semibold text-ink-3">{state("vehicles") === "unclear" ? t("sum.unclear") : t("sum.notMentioned")}</p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <Fact
            icon="injury"
            label={t("sum.injury")}
            value={data.injury_reported ? t("sum.injuryYes") : t("sum.injuryNo")}
            alert={data.injury_reported}
            state={state("injury_reported")}
          />
          <Fact
            icon="block"
            label={t("sum.road")}
            value={data.road_blocked ? t("sum.roadYes") : t("sum.roadNo")}
            alert={data.road_blocked}
            state={state("road_blocked")}
          />
        </div>
      </div>
    </article>
  );
}

type FactState = "known" | "missing" | "unclear";

function Fact({
  icon,
  label,
  value,
  alert,
  state = "known",
}: {
  icon: "injury" | "block";
  label: string;
  value: string;
  alert: boolean;
  state?: FactState;
}) {
  const { t } = useT();
  // Not mentioned / unclear are shown as such — never as a confident "no".
  if (state !== "known")
    return (
      <div className="rounded-xl border border-dashed border-hazard bg-hazard-soft/60 p-3 text-ink">
        <p className="flex items-center gap-1.5 text-xs font-semibold opacity-80">
          <Icon name={icon} className="h-3.5 w-3.5" /> {label}
        </p>
        <p className="mt-1 text-base font-bold">{state === "unclear" ? t("sum.unclear") : t("sum.notMentioned")}</p>
      </div>
    );
  return (
    <div className={`rounded-xl p-3 ${alert ? "bg-signal-soft text-signal-deep" : "bg-paper text-ink-2"}`}>
      <p className="flex items-center gap-1.5 text-xs font-semibold opacity-80">
        <Icon name={icon} className="h-3.5 w-3.5" /> {label}
      </p>
      <p className="mt-1 text-base font-bold">{value}</p>
    </div>
  );
}
