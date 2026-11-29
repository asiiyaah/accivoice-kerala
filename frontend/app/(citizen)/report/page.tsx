"use client";

import Link from "next/link";
import Icon, { type IconName } from "@/components/Icon";
import ReportHeader from "@/components/ReportHeader";
import { type StringKey, useT } from "@/lib/i18n";

const TIPS: { icon: IconName; t: StringKey; d: StringKey }[] = [
  { icon: "pin", t: "intro.whereT", d: "intro.whereD" },
  { icon: "car", t: "intro.vehT", d: "intro.vehD" },
  { icon: "injury", t: "intro.injT", d: "intro.injD" },
  { icon: "block", t: "intro.roadT", d: "intro.roadD" },
];

export default function ReportIntro() {
  const { t } = useT();
  return (
    <main className="flex flex-1 flex-col">
      <ReportHeader back={{ href: "/", label: t("common.home") }} step={0} />

      <section className="mt-8 flex-1 animate-rise">
        <h1 className="font-display text-[34px] font-bold leading-[1.05] tracking-tight">
          {t("intro.title")}
        </h1>
        <p className="mt-2 text-ink-2">{t("intro.sub")}</p>

        <ul className="mt-6 grid grid-cols-2 gap-2.5">
          {TIPS.map((tip) => (
            <li key={tip.t} className="rounded-2xl border border-line bg-card p-4">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-paper-2 text-ink">
                <Icon name={tip.icon} className="h-5 w-5" />
              </span>
              <p className="mt-3 font-bold">{t(tip.t)}</p>
              <p className="text-xs leading-snug text-ink-3">{t(tip.d)}</p>
            </li>
          ))}
        </ul>

        <figure className="relative mt-6 rounded-2xl rounded-bl-md bg-ink p-5 text-white">
          <Icon name="quote" className="absolute right-4 top-4 h-6 w-6 text-hazard" strokeWidth={2.4} />
          <figcaption className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/50">
            {t("intro.example")}
          </figcaption>
          <blockquote className="mt-2 font-display text-lg leading-snug">
            Kakkanad junctioninte aduthu oru accident undayi. Bike-um car-um aanu. Bike rider injured
            aanu. Road block aanu.
          </blockquote>
        </figure>
      </section>

      <Link
        href="/report/listening"
        className="mt-6 flex items-center justify-center gap-2.5 rounded-2xl bg-signal py-5 text-lg font-bold text-white shadow-[inset_0_-4px_0_rgb(0_0_0/0.2)] active:translate-y-px"
      >
        <Icon name="mic" className="h-5 w-5" strokeWidth={2.3} /> {t("intro.start")}
      </Link>
    </main>
  );
}
