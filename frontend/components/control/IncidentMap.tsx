"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect } from "react";
import { MapContainer, Marker, TileLayer, Tooltip, useMap } from "react-leaflet";
import { KOCHI_CENTER } from "@/lib/geo";
import { useFacilities } from "@/lib/hooks";
import type { Facility, Incident, Priority } from "@/types/incident";

const PRIORITY_COLOR: Record<Priority, string> = {
  CRITICAL: "#a855f7",
  HIGH: "#e2321f",
  MEDIUM: "#f3b10a",
  LOW: "#9ca3af",
};

function incidentIcon(i: Incident, selected: boolean) {
  const c = i.status === "RESOLVED" ? "#6b7280" : PRIORITY_COLOR[i.priority] ?? "#e2321f";
  const pulse = i.status !== "RESOLVED";
  const size = selected ? 22 : 16;
  return L.divIcon({
    className: "",
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<span class="av-pin${pulse ? " av-pulse" : ""}" style="--c:${c};width:${size}px;height:${size}px;${
      selected ? "box-shadow:0 0 0 3px #fff,0 0 0 6px " + c : ""
    }"></span>`,
  });
}

const FACILITY_GLYPH: Record<Facility["type"], { letter: string; color: string }> = {
  hospital: { letter: "H", color: "#0e7a4b" },
  ambulance: { letter: "A", color: "#1f5fbf" },
  police: { letter: "P", color: "#475569" },
};

function facilityIcon(f: Facility) {
  const g = FACILITY_GLYPH[f.type];
  return L.divIcon({
    className: "",
    iconSize: [18, 18],
    iconAnchor: [9, 9],
    html: `<span class="av-fac" style="--c:${g.color}">${g.letter}</span>`,
  });
}

function FitTo({ points, focus }: { points: [number, number][]; focus?: [number, number] | null }) {
  const map = useMap();
  const key = focus ? focus.join() : points.map((p) => p.join()).join("|");
  useEffect(() => {
    if (focus) map.setView(focus, 14, { animate: true });
    else if (points.length > 1) map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 14 });
    else if (points.length === 1) map.setView(points[0], 14);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

export default function IncidentMap({
  incidents,
  selectedId,
  focus,
  showFacilities = true,
  facilityTypes,
  onSelect,
  className = "h-full w-full",
}: {
  incidents: Incident[];
  selectedId?: string | null;
  focus?: [number, number] | null;
  showFacilities?: boolean;
  facilityTypes?: Facility["type"][];
  onSelect?: (id: string) => void;
  className?: string;
}) {
  const located = incidents.filter((i) => i.latitude != null && i.longitude != null);
  const points = located.map((i) => [i.latitude!, i.longitude!] as [number, number]);
  const all = useFacilities();
  const facilities = showFacilities ? all.filter((f) => !facilityTypes || facilityTypes.includes(f.type)) : [];

  return (
    <MapContainer
      center={focus ?? KOCHI_CENTER}
      zoom={12}
      className={className}
      zoomControl={false}
      attributionControl
      style={{ background: "#1c1914" }}
    >
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        className="av-dark-tiles"
      />
      <FitTo points={points} focus={focus} />
      {facilities.map((f) => (
        <Marker key={f.id} position={[f.latitude, f.longitude]} icon={facilityIcon(f)}>
          <Tooltip direction="top" offset={[0, -8]}>{f.name}</Tooltip>
        </Marker>
      ))}
      {located.map((i) => (
        <Marker
          key={i.id}
          position={[i.latitude!, i.longitude!]}
          icon={incidentIcon(i, i.id === selectedId)}
          zIndexOffset={i.id === selectedId ? 1000 : 500}
          eventHandlers={onSelect ? { click: () => onSelect(i.id) } : undefined}
        >
          <Tooltip direction="top" offset={[0, -10]}>
            <b>{i.id}</b> · {i.location}
          </Tooltip>
        </Marker>
      ))}
    </MapContainer>
  );
}
