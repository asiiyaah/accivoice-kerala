"use client";

import dynamic from "next/dynamic";

/** Google Maps needs a configured key; keep the open map usable without one. */
const Map = dynamic(
  () => process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
    ? import("./IncidentMap")
    : import("./OpenStreetMapMap"),
  {
  ssr: false,
  loading: () => <div className="grid h-full w-full place-items-center bg-night-2 text-xs text-white/40">Loading map…</div>,
  },
);

export default Map;
