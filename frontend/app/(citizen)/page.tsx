"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import DemoSwitcher from "@/components/DemoSwitcher";
import Icon from "@/components/Icon";
import LocationChip from "@/components/LocationChip";
import { Brand } from "@/components/ReportHeader";
import { USE_MOCK } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { LanguageToggle, useT } from "@/lib/i18n";
import { useReport } from "@/lib/report-store";

/** Staff consoles; each sends signed-out visitors to its own sign-in, then back. */
const STAFF = [
  { href: "/control", icon: "police", label: "home.staffPolice" },
  { href: "/hospital", icon: "hospital", label: "home.staffHospital" },
  { href: "/admin", icon: "console", label: "home.staffAdmin" },
] as const;

const HOW = [
  { n: "01", t: "home.how1t", d: "home.how1d" },
  { n: "02", t: "home.how2t", d: "home.how2d" },
  { n: "03", t: "home.how3t", d: "home.how3d" },
] as const;

export default function Home() {
  const router = useRouter();
  const { report, reset } = useReport();
  const { user } = useAuth("reporter");
  const { t } = useT();

  function startReport() {
    reset();
    router.push("/report");
  }

  return (
    <main className="flex flex-1 flex-col">
      <header className="flex items-center justify-between">
        <span className="lg:hidden"><Brand /></span>
        <span className="hidden text-[11px] font-bold uppercase tracking-[0.18em] text-ink-3 lg:inline">{t("home.eyebrow")}</span>
        <span className="flex items-center gap-2">
          {USE_MOCK ? (
            <DemoSwitcher />
          ) : (
            <span
              title="Connected to live backend"
              className="hidden items-center gap-1.5 rounded-full border border-line bg-card px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-ink-2 min-[400px]:inline-flex"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-go" />
              {t("common.live")}
            </span>
          )}
          <LanguageToggle />
          <Link
            href={user?.role === "reporter" ? "/reporter" : "/reporter/login"}
            className="whitespace-nowrap rounded-full bg-ink px-3 py-1.5 text-xs font-bold text-white"
          >
            {user?.role === "reporter" ? t("common.myReports") : t("common.signIn")}
          </Link>
        </span>
      </header>

      <section className="mt-10 animate-rise lg:mt-8">
        <p lang="ml" className="font-display text-[44px] font-bold leading-[1.05] tracking-tight lg:hidden">
          അപകടം
          <br />
          കണ്ടോ?
        </p>
        <h1 className="mt-3 max-w-[18rem] text-lg font-medium leading-snug text-ink-2 lg:sr-only">
          {t("home.subA")} <span className="text-ink">{t("home.subB")}</span> {t("home.subC")}
        </h1>
        <div className="mt-4">
          <LocationChip />
        </div>
      </section>

      <section className="relative my-8 flex flex-1 items-center justify-center overflow-x-clip">
        <span className="absolute h-64 w-64 animate-ring rounded-full border-2 border-signal/40" aria-hidden />
        <span
          className="absolute h-64 w-64 animate-ring rounded-full border-2 border-signal/40 [animation-delay:-1.2s]"
          aria-hidden
        />
        <button
          type="button"
          onClick={startReport}
          className="group relative flex h-60 w-60 flex-col items-center justify-center gap-2 rounded-full bg-signal text-white shadow-[0_24px_50px_-18px_rgb(181_35_19/0.75),inset_0_-8px_0_rgb(0_0_0/0.18),inset_0_6px_0_rgb(255_255_255/0.12)] transition active:scale-[0.96] active:shadow-[inset_0_-3px_0_rgb(0_0_0/0.2)]"
        >
          <span className="grid h-16 w-16 place-items-center rounded-full bg-white/15 ring-1 ring-white/25">
            <Icon name="mic" className="h-9 w-9" strokeWidth={2.2} />
          </span>
          <span className="font-display text-[30px] font-bold leading-none tracking-tight">
            {t("home.btn1")}
            <br />
            {t("home.btn2")}
          </span>
          <span className="text-xs font-bold uppercase tracking-[0.18em] text-white/75">{t("home.tap")}</span>
        </button>
        <span className="absolute bottom-0 inline-flex translate-y-1/2 items-center gap-1.5 rounded-full border border-line bg-card px-3 py-1 text-[11px] font-bold text-ink-2 shadow-sm">
          <span className="h-1.5 w-1.5 rounded-full bg-hazard" aria-hidden />
          {t("home.wispr")}
        </span>
      </section>

      <ol className="grid grid-cols-3 gap-2 lg:hidden">
        {HOW.map((h) => (
          <li key={h.n} className="rounded-xl border border-line bg-card/70 p-3">
            <p className="font-mono text-[11px] font-bold text-signal">{h.n}</p>
            <p className="mt-1 text-sm font-bold leading-tight">{t(h.t)}</p>
            <p className="mt-0.5 text-[11px] leading-snug text-ink-3">{t(h.d)}</p>
          </li>
        ))}
      </ol>

      {report.incidentId && (
        <Link
          href={`/incidents/${report.incidentId}`}
          className="mt-3 flex items-center justify-between rounded-xl bg-ink px-4 py-3.5 text-white"
        >
          <span className="text-sm">
            {t("home.yourReport")} <span className="font-mono font-bold text-hazard">{report.incidentId}</span>
          </span>
          <span className="inline-flex items-center gap-1 text-sm font-bold">
            {t("home.track")} <Icon name="arrow" className="h-4 w-4" />
          </span>
        </Link>
      )}

      <a
        href="tel:112"
        className="mt-3 flex lg:hidden items-stretch overflow-hidden rounded-xl border border-ink/80 bg-card"
      >
        <span className="hazard w-3 shrink-0" aria-hidden />
        <span className="flex flex-1 items-center justify-between px-4 py-3">
          <span className="text-sm text-ink-2">
            {t("common.dangerQ")}
            <span className="block font-bold text-ink">{t("common.dangerA")}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-3 py-2 font-mono text-lg font-bold text-white">
            <Icon name="phone" className="h-4 w-4" /> 112
          </span>
        </span>
      </a>

      <footer className="mt-6 border-t border-line pt-4 pb-1" aria-labelledby="staff-title">
        <p id="staff-title" className="text-xs font-bold text-ink-2">
          {t("home.staffTitle")} <span className="font-medium text-ink-3">· {t("home.staffSub")}</span>
        </p>
        <nav className="mt-2.5 grid grid-cols-3 gap-2">
          {STAFF.map((s) => (
            <Link
              key={s.href}
              href={s.href}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-line bg-card px-2 py-2.5 text-sm font-bold text-ink-2 transition hover:border-ink/40 hover:text-ink"
            >
              <Icon name={s.icon} className="hidden h-4 w-4 shrink-0 min-[360px]:block" />
              <span className="truncate">{t(s.label)}</span>
            </Link>
          ))}
        </nav>
      </footer>
    </main>
  );
}
