"use client";

import Link from "next/link";
import BackLink from "@/components/BackLink";

const TIPS = [
  { icon: "📍", text: "Where it happened — a junction, landmark or road" },
  { icon: "🚗", text: "Which vehicles are involved" },
  { icon: "🩹", text: "If anyone looks injured" },
  { icon: "🚧", text: "If the road is blocked" },
];

export default function ReportIntro() {
  return (
    <main className="flex flex-1 flex-col">
      <BackLink href="/" />

      <section className="mt-6 flex-1 space-y-6">
        <div className="space-y-2">
          <h1 className="text-2xl font-extrabold">Tell us what you see</h1>
          <p className="text-slate-600">Speak naturally, the way you&apos;d tell a friend. Try to mention:</p>
        </div>

        <ul className="space-y-3">
          {TIPS.map((t) => (
            <li key={t.text} className="flex items-center gap-3 rounded-xl bg-white p-4 shadow-sm">
              <span className="text-2xl" aria-hidden>{t.icon}</span>
              <span className="font-medium">{t.text}</span>
            </li>
          ))}
        </ul>

        <div className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-600">
          <p className="font-semibold text-slate-700">Example</p>
          <p className="mt-1 italic">
            &ldquo;Kakkanad junctioninte aduthu oru accident undayi. Bike-um car-um aanu. Bike rider
            injured aanu. Road block aanu.&rdquo;
          </p>
        </div>
      </section>

      <Link
        href="/report/listening"
        className="mt-6 block rounded-2xl bg-red-600 py-5 text-center text-xl font-bold text-white shadow-lg active:scale-[0.98]"
      >
        🎙️ Start speaking
      </Link>
    </main>
  );
}
