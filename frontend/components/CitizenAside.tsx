import Link from "next/link";
import Icon from "./Icon";
import { Brand } from "./ReportHeader";

const HOW = [
  { n: "01", t: "Speak", d: "Describe the accident in Malayalam, Manglish or English. No forms." },
  { n: "02", t: "Check", d: "See what we understood. Correct anything by voice." },
  { n: "03", t: "Help moves", d: "Police, ambulance, hospital and traffic teams are coordinated." },
];

/** Desktop-only context panel beside the reporting flow. */
export default function CitizenAside() {
  return (
    <aside className="sticky top-0 hidden h-dvh flex-col py-10 lg:flex">
      <Brand />
      <div className="my-auto max-w-lg py-10">
        <p lang="ml" className="font-display text-6xl font-bold leading-[1.02] tracking-tight xl:text-7xl">
          അപകടം കണ്ടോ?
        </p>
        <p className="mt-4 text-2xl font-medium leading-snug text-ink-2">
          See an accident. <span className="text-ink">Speak naturally.</span> Get the right help moving.
        </p>

        <ol className="mt-10 space-y-5">
          {HOW.map((h) => (
            <li key={h.n} className="flex gap-4">
              <span className="font-mono text-sm font-bold text-signal">{h.n}</span>
              <span>
                <span className="block font-bold">{h.t}</span>
                <span className="text-sm text-ink-2">{h.d}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>

      <div className="max-w-lg space-y-3">
        <a href="tel:112" className="flex items-stretch overflow-hidden rounded-xl border border-ink/80 bg-card">
          <span className="hazard w-3 shrink-0" aria-hidden />
          <span className="flex flex-1 items-center justify-between px-4 py-3">
            <span className="text-sm text-ink-2">
              Someone in immediate danger?
              <span className="block font-bold text-ink">Call emergency services</span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-3 py-2 font-mono text-lg font-bold text-white">
              <Icon name="phone" className="h-4 w-4" /> 112
            </span>
          </span>
        </a>
        <p className="flex items-center justify-between text-xs text-ink-3">
          <span>Prototype — responses are simulated.</span>
          <Link href="/control" className="font-semibold text-ink-2 hover:text-ink">
            Control room →
          </Link>
        </p>
      </div>
    </aside>
  );
}
