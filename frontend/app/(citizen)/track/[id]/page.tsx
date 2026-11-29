"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Icon from "@/components/Icon";
import ReportHeader from "@/components/ReportHeader";
import { getGuestTracking } from "@/lib/api";
import { type StringKey, useT } from "@/lib/i18n";
import type { GuestTrackingProgress } from "@/types/incident";

const POLL_MS = 5000;

export default function GuestIncidentTrackingPage() {
  const { t, status, event: eventText } = useT();
  const { id } = useParams<{ id: string }>();
  const tokenHandled = useRef(false);
  const [trackingToken, setTrackingToken] = useState<string | null>(null);
  const [tokenReady, setTokenReady] = useState(false);
  const [incident, setIncident] = useState<GuestTrackingProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (tokenHandled.current) return;
    tokenHandled.current = true;
    const token = new URLSearchParams(window.location.hash.slice(1)).get("token");
    if (window.location.hash) {
      window.history.replaceState(window.history.state, "", `${window.location.pathname}${window.location.search}`);
    }
    if (!token) setError(t("guest.invalid"));
    else setTrackingToken(token);
    setTokenReady(true);
  }, []);

  useEffect(() => {
    if (!tokenReady || !trackingToken) return;
    const token = trackingToken;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;

    async function poll() {
      try {
        const progress = await getGuestTracking(id, token);
        if (!active) return;
        setIncident(progress);
        setError(null);
        if (progress.status !== "RESOLVED") timer = setTimeout(poll, POLL_MS);
      } catch (cause) {
        if (!active) return;
        const message = cause instanceof Error ? cause.message : "Guest tracking is unavailable. Reopen the tracking email.";
        if (message.includes("invalid or unavailable")) {
          setIncident(null);
          setTrackingToken(null);
        }
        setError(message);
      }
    }

    poll();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [id, retry, tokenReady, trackingToken]);

  const statusRows: [string, string][] = incident ? [
    [t("svc.incident"), incident.status],
    ...(incident.verification_status
      ? ([[t("svc.verification"), `ver.${incident.verification_status}`]] as [string, string][])
      : []),
    [t("svc.police"), incident.police_status],
    [t("svc.ambulance"), incident.ambulance_status],
    [t("svc.hospital"), incident.hospital_status],
    [t("svc.traffic"), incident.traffic_status],
  ] : [];

  return (
    <main className="flex flex-1 flex-col">
      <ReportHeader back={{ href: "/", label: t("common.home") }} />
      <div className="mt-7 flex items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-3">{t("guest.eyebrow")}</p>
          <h1 className="mt-1 font-display text-3xl font-bold leading-tight">{t("guest.title")}</h1>
        </div>
        {incident && <span className="rounded-full bg-ink px-3 py-1.5 font-mono text-sm font-bold text-hazard">{incident.incident_id}</span>}
      </div>

      {!incident && (
        <div className="mt-6 rounded-2xl border border-line bg-card p-4" aria-live="polite">
          {error ? (
            <>
              <p role="alert" className="text-sm text-signal-deep">{error}</p>
              {trackingToken && !error.includes("invalid or unavailable") && (
                <button onClick={() => setRetry((value) => value + 1)} className="mt-3 rounded-xl bg-ink px-4 py-2 text-sm font-bold text-white">
                  {t("guest.tryAgain")}
                </button>
              )}
            </>
          ) : (
            <p className="text-sm text-ink-2">{t("guest.loading")}</p>
          )}
        </div>
      )}

      {incident && (
        <>
          <section className="mt-5 rounded-2xl bg-ink p-5 text-white">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/45">{t("guest.location")}</p>
            <p className="mt-1 font-display text-2xl font-bold">{incident.location}</p>
            <p className="mt-3 text-sm text-white/65">{t("guest.priority")} <b className="text-white">{t(`prio.${incident.priority}` as StringKey)}</b></p>
            <p className="mt-1 text-xs text-white/45">{t("guest.created", { time: new Date(incident.created_at).toLocaleString() })}</p>
          </section>

          <section className="mt-4 rounded-2xl border border-line bg-card p-5">
            <h2 className="text-[11px] font-bold uppercase tracking-[0.16em] text-ink-3">{t("guest.response")}</h2>
            <dl className="mt-3 divide-y divide-line">
              {statusRows.map(([label, value]) => (
                <div key={label} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
                  <dt className="text-sm text-ink-2">{label}</dt>
                  <dd className="text-right text-sm font-bold">{value.startsWith("ver.") ? t(value as StringKey) : status(value)}</dd>
                </div>
              ))}
              {incident.assigned_hospital_name && (
                <div className="flex items-center justify-between gap-4 py-3">
                  <dt className="text-sm text-ink-2">{t("guest.hospital")}</dt>
                  <dd className="text-right text-sm font-bold">{incident.assigned_hospital_name}</dd>
                </div>
              )}
            </dl>
          </section>

          <section className="mt-4 rounded-2xl border border-line bg-card p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[11px] font-bold uppercase tracking-[0.16em] text-ink-3">{t("guest.timeline")}</h2>
              <span className="text-[11px] text-ink-3">{t("guest.updated", { time: new Date(incident.updated_at).toLocaleString() })}</span>
            </div>
            {incident.timeline.length ? (
              <ol className="mt-4 space-y-4">
                {incident.timeline.map((event, index) => (
                  <li key={`${event.timestamp}-${event.event}-${index}`} className="flex gap-3">
                    <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-go/10 text-go">
                      <Icon name="check" className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold">{eventText(event.message)}</p>
                      <time className="mt-0.5 block text-xs text-ink-3" dateTime={event.timestamp}>
                        {new Date(event.timestamp).toLocaleString()}
                      </time>
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-3 text-sm text-ink-3">{t("guest.noUpdates")}</p>
            )}
          </section>

          <p className="mt-4 rounded-xl bg-paper-2 p-3 text-xs leading-relaxed text-ink-2">
            {t("guest.privacy")}
          </p>
          <button onClick={() => setRetry((value) => value + 1)} className="mt-3 self-start text-sm font-bold text-signal">
            {t("guest.refresh")}
          </button>
          {error && <p role="status" className="mt-2 text-xs text-signal-deep">{error}</p>}
          <p className="mt-3 text-center text-[11px] text-ink-3">{t("guest.expires")}</p>
        </>
      )}

      <Link href="/" className="mt-6 py-2 text-center text-sm font-semibold text-ink-2">{t("guest.return")}</Link>
    </main>
  );
}
