"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Icon, { type IconName } from "@/components/Icon";
import ReportHeader from "@/components/ReportHeader";
import { myReports } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { type StringKey, useT } from "@/lib/i18n";
import type { Incident } from "@/types/incident";

export default function MyReports() {
  const { t } = useT();
  const router = useRouter();
  const { user, ready, logout } = useAuth("reporter");
  const [reports, setReports] = useState<Incident[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (ready && user?.role !== "reporter") router.replace("/reporter/login?next=/reporter");
  }, [ready, user, router]);

  useEffect(() => {
    if (user?.role !== "reporter") return;
    let alive = true;
    const load = () =>
      myReports(user.email)
        .then((r) => alive && (setReports(r), setError(null)))
        .catch((e) => alive && setError(e instanceof Error ? e.message : "Couldn't load your reports"));
    load();
    const t = setInterval(load, 5000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [user]);

  if (!ready || user?.role !== "reporter") return null;

  const active = (reports ?? []).filter((r) => r.status !== "RESOLVED");
  const past = (reports ?? []).filter((r) => r.status === "RESOLVED");

  return (
    <main className="flex flex-1 flex-col">
      <ReportHeader
        back={{ href: "/", label: t("common.home") }}
        right={
          <button
            type="button"
            onClick={() => {
              logout();
              router.replace("/");
            }}
            className="text-sm font-semibold text-ink-2 hover:text-ink"
          >
            {t("mine.logout")}
          </button>
        }
      />

      <section className="mt-6 flex-1">
        <p className="text-sm text-ink-3">{t("mine.signedInAs", { email: user.email })}</p>
        <h1 className="mt-1 font-display text-[34px] font-bold leading-[1.05] tracking-tight">{t("mine.title")}</h1>

        {error && <p className="mt-4 rounded-xl bg-signal-soft p-3 text-sm text-signal-deep">{error}</p>}

        {reports === null ? (
          <div className="mt-6 space-y-3" aria-label="Loading">
            {[0, 1].map((k) => (
              <div key={k} className="h-36 animate-pulse rounded-2xl bg-paper-2" />
            ))}
          </div>
        ) : reports.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-dashed border-line p-6 text-center">
            <p className="font-bold">{t("mine.none")}</p>
            <p className="mt-1 text-sm text-ink-3">
              {t("mine.noneHint", { email: user.email })}
            </p>
            <Link href="/report" className="mt-4 inline-flex items-center gap-2 rounded-xl bg-signal px-4 py-2.5 text-sm font-bold text-white">
              <Icon name="mic" className="h-4 w-4" /> {t("mine.report")}
            </Link>
          </div>
        ) : (
          <>
            {active.length > 0 && <Group title={t("mine.active")} items={active} />}
            {past.length > 0 && <Group title={t("mine.resolved")} items={past} />}
          </>
        )}
      </section>
    </main>
  );
}

function Group({ title, items }: { title: string; items: Incident[] }) {
  return (
    <section className="mt-6">
      <h2 className="mb-2 text-[11px] font-bold uppercase tracking-[0.18em] text-ink-3">{title}</h2>
      <ul className="space-y-3">
        {items.map((i) => (
          <li key={i.id}>
            <ReportCard incident={i} />
          </li>
        ))}
      </ul>
    </section>
  );
}

const SERVICES: { key: keyof Incident; icon: IconName; label: StringKey }[] = [
  { key: "police_status", icon: "police", label: "svc.police" },
  { key: "hospital_status", icon: "hospital", label: "svc.hospital" },
  { key: "ambulance_status", icon: "ambulance", label: "svc.ambulance" },
];

function ReportCard({ incident: i }: { incident: Incident }) {
  const { t, status, vehicle, ago } = useT();
  const resolved = i.status === "RESOLVED";
  return (
    <Link
      href={`/incidents/${i.id}`}
      className={`block overflow-hidden rounded-2xl border border-line bg-card transition hover:border-ink/40 ${resolved ? "opacity-70" : ""}`}
    >
      <div className="flex items-start justify-between gap-3 px-4 pt-4">
        <div>
          <p className="font-mono text-sm font-bold text-signal">{i.id}</p>
          <p className="mt-0.5 font-display text-xl font-bold leading-tight">{i.location}</p>
          <p className="text-xs text-ink-3">
            {[i.vehicles.map(vehicle).join(" + "), ago(i.created_at)].filter(Boolean).join(" · ")}
          </p>
        </div>
        <span
          className={`shrink-0 rounded-md px-2 py-1 text-[10px] font-bold uppercase tracking-wider ${
            resolved ? "bg-go-soft text-go" : i.status === "REPORTED" ? "bg-hazard-soft text-ink" : "bg-move-soft text-move"
          }`}
        >
          {status(i.status)}
        </span>
      </div>
      <ul className="mt-3 grid grid-cols-3 divide-x divide-line border-t border-line">
        {SERVICES.map((s) => {
          const v = String(i[s.key]);
          const done = ["ARRIVED", "ACCEPTED", "AT_HOSPITAL"].includes(v);
          return (
            <li key={s.label} className="px-3 py-2.5">
              <p className="flex items-center gap-1 text-[11px] text-ink-3">
                <Icon name={s.icon} className="h-3 w-3" /> {t(s.label)}
              </p>
              <p className={`truncate text-xs font-bold ${done ? "text-go" : v === "NOT_REQUIRED" || v === "PENDING" ? "text-ink-3" : "text-move"}`}>
                {v === "NOT_REQUIRED" || v === "PENDING" ? t("st.WAITING") : status(v)}
              </p>
            </li>
          );
        })}
      </ul>
      <p className="flex items-center justify-between border-t border-line px-4 py-2.5 text-xs font-bold">
        {t("mine.viewLive")} <Icon name="arrow" className="h-4 w-4" />
      </p>
    </Link>
  );
}
