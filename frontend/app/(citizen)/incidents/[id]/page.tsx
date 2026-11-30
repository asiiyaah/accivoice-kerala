"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import AccidentSummary from "@/components/AccidentSummary";
import ReportHeader from "@/components/ReportHeader";
import ServiceTracker, { STAGES } from "@/components/ServiceTracker";
import Timeline from "@/components/Timeline";
import { getIncident } from "@/lib/api";
import { useT } from "@/lib/i18n";
import type { Incident } from "@/types/incident";

const POLL_MS = 4000;

function useElapsed(since?: string) {
  const [now, setNow] = useState(() => Date.now());
  const { ago } = useT();
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!since) return "";
  return ago(since, now);
}

export default function IncidentStatus() {
  const { id } = useParams<{ id: string }>();
  const { t } = useT();
  const [incident, setIncident] = useState<Incident | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastChecked, setLastChecked] = useState<number | null>(null);
  const elapsed = useElapsed(incident?.created_at);

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const data = await getIncident(id);
        if (!alive) return;
        setIncident(data);
        setError(null);
        setLastChecked(Date.now());
        if (data.status !== "RESOLVED") timer = setTimeout(poll, POLL_MS);
      } catch (e) {
        if (!alive) return;
        setError(e instanceof Error ? e.message : "Couldn't load incident");
        timer = setTimeout(poll, POLL_MS * 2);
      }
    }
    poll();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [id]);

  if (!incident) {
    return (
      <main className="flex flex-1 flex-col">
        <ReportHeader back={{ href: "/", label: t("common.home") }} />
        <div className="flex flex-1 items-center justify-center">
          {error ? (
            <p role="alert" className="rounded-xl bg-signal-soft p-4 text-sm font-medium text-signal-deep">{error}</p>
          ) : (
            <p className="font-mono text-sm text-ink-3">{t("track.loading", { id })}</p>
          )}
        </div>
      </main>
    );
  }

  const resolved = incident.status === "RESOLVED";
  const headline =
    incident.verification_status === "REJECTED"
      ? t("track.rejected")
      : resolved
        ? t("track.closedThanks")
        : incident.ambulance_status === "AT_HOSPITAL"
          ? t("track.atHospital", { name: incident.selected_hospital ?? incident.hospital?.name ?? t("svc.hospital") })
          : incident.ambulance_status === "TRANSPORTING"
            ? t("track.toHospital", { name: incident.selected_hospital ?? incident.hospital?.name ?? t("svc.hospital") })
        : incident.verification_status === "PENDING" && incident.status === "REPORTED"
          ? t("track.checking")
          : incident.status === "REPORTED"
            ? t("track.waiting")
            : t("track.onTheWay");

  return (
    <main className="flex flex-1 flex-col gap-6">
      <ReportHeader back={{ href: "/", label: t("common.home") }} />

      <header className={`overflow-hidden rounded-2xl text-white ${resolved ? "bg-go" : "bg-ink"}`} aria-live="polite">
        <div className="flex items-start justify-between px-5 pt-5">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-white/45">{t("track.incident")}</p>
            <p className="mt-1 font-mono text-[30px] font-bold leading-none tracking-wide text-hazard">{incident.id}</p>
          </div>
          <p className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider">
            {!resolved && !incident.notLive && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-signal" />}
            {resolved ? t("track.closed") : incident.notLive ? t("track.savedCopy") : t("track.live")}
          </p>
        </div>
        <div className="px-5 pb-5 pt-4">
          <p className="font-display text-2xl font-bold leading-tight">{headline}</p>
          <p className="mt-0.5 text-sm text-white/55">
            {incident.location} · {t("track.reported", { ago: elapsed })}
          </p>
        </div>
      </header>

      {incident.notLive && (
        <div className="rounded-2xl border border-hazard bg-hazard-soft p-4 text-sm">
          <p>
            <b>{t("track.notLiveA")}</b> {t("track.notLiveB")}
          </p>
          <Link href={`/login?next=${encodeURIComponent(`/incidents/${incident.id}`)}`} className="mt-2 inline-flex font-bold text-signal">
            {t("track.signInArrow")}
          </Link>
        </div>
      )}

      <section aria-labelledby="response-h">
        <h2 id="response-h" className="mb-2.5 text-[11px] font-bold uppercase tracking-[0.18em] text-ink-3">
          {t("track.response")}
        </h2>
        <ul className="space-y-2" aria-live="polite">
          <ServiceTracker icon="police" name={t("svc.police")} status={incident.police_status} stages={STAGES.police} />
          <ServiceTracker
            icon="ambulance"
            name={t("svc.ambulance")}
            status={incident.ambulance_status}
            stages={STAGES.ambulance}
            detail={incident.selected_ambulance}
          />
          <ServiceTracker
            icon="hospital"
            name={t("svc.hospital")}
            status={incident.hospital_status}
            stages={STAGES.hospital}
            detail={
              incident.hospital
                ? t("track.kmAway", { name: incident.hospital.name, km: incident.hospital.distance_km.toFixed(1) })
                : incident.hospital_status === "PENDING"
                  ? t("track.assignPending")
                  : incident.selected_hospital
            }
            pendingWhenNotRequired={incident.injury_reported}
          />
          <ServiceTracker icon="traffic" name={t("svc.traffic")} status={incident.traffic_status} stages={STAGES.traffic} />
        </ul>
      </section>

      <section aria-labelledby="timeline-h">
        <h2 id="timeline-h" className="mb-2.5 text-[11px] font-bold uppercase tracking-[0.18em] text-ink-3">
          {t("track.timeline")}
        </h2>
        <Timeline events={incident.timeline ?? []} />
      </section>

      {/* The backend's witness view omits report details; show them only if this device has them. */}
      {(!incident.limited || incident.witnessDetails) && (
        <section aria-labelledby="details-h">
          <h2 id="details-h" className="mb-2.5 text-[11px] font-bold uppercase tracking-[0.18em] text-ink-3">
            {t("track.yourReport")}
          </h2>
          <AccidentSummary data={incident} title={t("sum.confirmed")} />
        </section>
      )}

      <p className="text-center text-xs text-ink-3">
        {error ? (
          <span className="font-semibold text-signal">{t("track.retrying")}</span>
        ) : (
          <>{t("track.autoUpdate", { time: lastChecked ? new Date(lastChecked).toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" }) : "—" })}</>
        )}
        <br />
        {t("common.prototype")}
      </p>
    </main>
  );
}
