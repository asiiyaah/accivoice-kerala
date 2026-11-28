"use client";

import dynamic from "next/dynamic";

/** Google Maps touches `window`, so the map only renders on the client. */
const Map = dynamic(() => import("./IncidentMap"), {
  ssr: false,
  loading: () => <div className="grid h-full w-full place-items-center bg-night-2 text-xs text-white/40">Loading map…</div>,
});

export default Map;
