"use client";

import { LanguageToggle, useT } from "@/lib/i18n";
import Link from "next/link";
import Icon from "./Icon";

const STEPS = ["step.speak", "step.check", "step.details", "step.sent"] as const;

/** Back link + 4-step progress used across the /report screens. */
export default function ReportHeader({
  back,
  step,
  tone = "light",
  right,
  hideLang,
}: {
  back?: { href: string; label?: string };
  step?: 0 | 1 | 2 | 3;
  tone?: "light" | "dark";
  right?: React.ReactNode;
  /** Hide the interface-language switch (e.g. where another language control sits). */
  hideLang?: boolean;
}) {
  const dark = tone === "dark";
  const { t } = useT();
  return (
    <header className="space-y-4">
      <div className="flex h-10 items-center justify-between">
        {back ? (
          <Link
            href={back.href}
            className={`-ml-2 inline-flex items-center gap-1.5 rounded-full px-2 py-2 text-sm font-semibold ${
              dark ? "text-white/70 hover:text-white" : "text-ink-2 hover:text-ink"
            }`}
          >
            <Icon name="back" className="h-4 w-4" /> {back.label ?? t("common.back")}
          </Link>
        ) : (
          <span />
        )}
        <span className="flex items-center gap-2">
          {right}
          {!hideLang && !dark && <LanguageToggle />}
        </span>
      </div>
      {step !== undefined && (
        <ol className="grid grid-cols-4 gap-1.5" aria-label={t("step.of", { n: step + 1 })}>
          {STEPS.map((s, i) => (
            <li key={s} className="space-y-1.5">
              <div
                className={`h-1 rounded-full ${
                  i <= step ? (dark ? "bg-signal" : "bg-ink") : dark ? "bg-night-line" : "bg-line"
                }`}
              />
              <p
                className={`text-[11px] font-bold uppercase tracking-[0.12em] ${
                  i === step ? (dark ? "text-white" : "text-ink") : dark ? "text-white/35" : "text-ink-3"
                }`}
              >
                {i + 1}. {t(s)}
              </p>
            </li>
          ))}
        </ol>
      )}
    </header>
  );
}

export function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="relative grid h-9 w-9 place-items-center overflow-hidden rounded-[10px] bg-signal text-white shadow-[inset_0_-3px_0_rgb(0_0_0/0.2)]">
        <Icon name="mic" className="h-5 w-5" strokeWidth={2.2} />
      </span>
      <div className="leading-none">
        <p className="font-display text-[19px] font-bold tracking-tight">AcciVoice</p>
        <p className="mt-0.5 text-[10px] font-bold uppercase tracking-[0.22em] text-ink-3">Kerala</p>
      </div>
    </div>
  );
}
