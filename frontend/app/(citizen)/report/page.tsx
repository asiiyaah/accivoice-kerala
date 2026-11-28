"use client";

import Link from "next/link";
import Icon, { type IconName } from "@/components/Icon";
import ReportHeader from "@/components/ReportHeader";

const TIPS: { icon: IconName; t: string; d: string }[] = [
  { icon: "pin", t: "Where", d: "Junction, landmark or road name" },
  { icon: "car", t: "Vehicles", d: "Bike, car, bus, auto, lorry…" },
  { icon: "injury", t: "Injuries", d: "Is anyone hurt?" },
  { icon: "block", t: "Road", d: "Is traffic blocked?" },
];

export default function ReportIntro() {
  return (
    <main className="flex flex-1 flex-col">
      <ReportHeader back={{ href: "/", label: "Home" }} step={0} />

      <section className="mt-8 flex-1 animate-rise">
        <h1 className="font-display text-[34px] font-bold leading-[1.05] tracking-tight">
          Tell us like you&apos;d tell a friend.
        </h1>
        <p className="mt-2 text-ink-2">No forms. Just mention these if you can:</p>

        <ul className="mt-6 grid grid-cols-2 gap-2.5">
          {TIPS.map((t) => (
            <li key={t.t} className="rounded-2xl border border-line bg-card p-4">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-paper-2 text-ink">
                <Icon name={t.icon} className="h-5 w-5" />
              </span>
              <p className="mt-3 font-bold">{t.t}</p>
              <p className="text-xs leading-snug text-ink-3">{t.d}</p>
            </li>
          ))}
        </ul>

        <figure className="relative mt-6 rounded-2xl rounded-bl-md bg-ink p-5 text-white">
          <Icon name="quote" className="absolute right-4 top-4 h-6 w-6 text-hazard" strokeWidth={2.4} />
          <figcaption className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/50">
            For example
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
        <Icon name="mic" className="h-5 w-5" strokeWidth={2.3} /> Start speaking
      </Link>
    </main>
  );
}
