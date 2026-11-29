"use client";

import { useT } from "@/lib/i18n";
import { useEffect, useState } from "react";
import { nearestPlace } from "@/lib/geo";
import { useReport } from "@/lib/report-store";
import Icon from "./Icon";

type State = "idle" | "locating" | "denied" | "unavailable";

/** Shows where the witness is; asks for location only when tapped (or if already allowed). */
export default function LocationChip() {
  const { t } = useT();
  const { report, ready, update } = useReport();
  const [state, setState] = useState<State>("idle");

  function locate() {
    if (!("geolocation" in navigator)) return setState("unavailable");
    setState("locating");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        update({ coords: [pos.coords.latitude, pos.coords.longitude] });
        setState("idle");
      },
      (err) => setState(err.code === err.PERMISSION_DENIED ? "denied" : "unavailable"),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  // If permission was granted before, refresh silently.
  useEffect(() => {
    if (!ready || report.coords) return;
    navigator.permissions?.query({ name: "geolocation" }).then((p) => p.state === "granted" && locate()).catch(() => {});
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

  const place = report.coords ? nearestPlace(report.coords) : null;
  // Only name a place when it's actually close; otherwise show it's detected.
  const label = place ? (place.distance < 3 ? t("loc.near", { place: place.name }) : t("loc.detected")) : null;

  if (label)
    return (
      <p className="inline-flex items-center gap-2 rounded-full border border-line bg-card px-3 py-1.5 text-sm">
        <span className="relative flex h-2 w-2">
          <span className="absolute h-full w-full animate-ping rounded-full bg-go opacity-60" />
          <span className="relative h-2 w-2 rounded-full bg-go" />
        </span>
        <span className="font-semibold">{label}</span>
        <span className="text-ink-3">{t("loc.shared")}</span>
      </p>
    );

  return (
    <button
      type="button"
      onClick={locate}
      disabled={state === "locating"}
      className="inline-flex items-center gap-2 rounded-full border border-dashed border-ink/30 px-3 py-1.5 text-sm font-semibold text-ink-2"
    >
      <Icon name="pin" className="h-4 w-4" />
      {state === "locating"
        ? t("loc.finding")
        : state === "denied"
          ? t("loc.denied")
          : state === "unavailable"
            ? t("loc.unavailable")
            : t("loc.share")}
    </button>
  );
}
