"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect } from "react";
import { MapContainer, Marker, TileLayer, Tooltip, useMap } from "react-leaflet";
import { KOCHI_CENTER } from "@/lib/geo";
import { useFacilities } from "@/lib/hooks";
import type { Facility, Incident, Priority } from "@/types/incident";

const PRIORITY_COLOR: Record<Priority, string> = {
  CRITICAL: "#a855f7", HIGH: "#e2321f", MEDIUM: "#f3b10a", LOW: "#9ca3af",
};
const FACILITY_GLYPH: Record<Facility["type"], { letter: string; color: string }> = {
  hospital: { letter: "H", color: "#0e7a4b" }, ambulance: { letter: "A", color: "#1f5fbf" }, police: { letter: "P", color: "#475569" },
};

function incidentIcon(incident: Incident, selected: boolean) {
  const color = incident.status === "RESOLVED" ? "#6b7280" : PRIORITY_COLOR[incident.priority] ?? "#e2321f";
  const size = selected ? 22 : 16;
  return L.divIcon({ className: "", iconSize: [size, size], iconAnchor: [size / 2, size / 2], html: `<span class="av-pin${incident.status !== "RESOLVED" ? " av-pulse" : ""}" style="--c:${color};width:${size}px;height:${size}px"></span>` });
}

function facilityIcon(facility: Facility) {
  const glyph = FACILITY_GLYPH[facility.type];
  return L.divIcon({ className: "", iconSize: [18, 18], iconAnchor: [9, 9], html: `<span class="av-fac" style="--c:${glyph.color}">${glyph.letter}</span>` });
}

function FitTo({ points, focus }: { points: [number, number][]; focus?: [number, number] | null }) {
  const map = useMap();
  const key = focus ? focus.join() : points.map((point) => point.join()).join("|");
  useEffect(() => {
    if (focus) map.setView(focus, 14, { animate: true });
    else if (points.length > 1) map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 14 });
    else if (points.length === 1) map.setView(points[0], 14);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

export default function OpenStreetMapMap({
  incidents, selectedId, focus, showFacilities = true, facilityTypes, onSelect, className = "h-full w-full",
}: {
  incidents: Incident[];
  selectedId?: string | null;
  focus?: [number, number] | null;
  showFacilities?: boolean;
  facilityTypes?: Facility["type"][];
  onSelect?: (id: string) => void;
  className?: string;
}) {
  const facilities = useFacilities();
  const located = incidents.filter((incident) => incident.latitude != null && incident.longitude != null);
  const points = located.map((incident) => [incident.latitude!, incident.longitude!] as [number, number]);
  const visibleFacilities = showFacilities ? facilities.filter((facility) => !facilityTypes || facilityTypes.includes(facility.type)) : [];

  return <MapContainer center={focus ?? KOCHI_CENTER} zoom={12} className={className} zoomControl={false} attributionControl style={{ background: "#1c1914" }}>
    <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' className="av-dark-tiles" />
    <FitTo points={points} focus={focus} />
    {visibleFacilities.map((facility) => <Marker key={facility.id} position={[facility.latitude, facility.longitude]} icon={facilityIcon(facility)}><Tooltip direction="top" offset={[0, -8]}>{facility.name}</Tooltip></Marker>)}
    {located.map((incident) => <Marker
      key={incident.id}
      position={[incident.latitude!, incident.longitude!]}
      icon={incidentIcon(incident, incident.id === selectedId)}
      zIndexOffset={incident.id === selectedId ? 1000 : 500}
      eventHandlers={onSelect ? { click: () => onSelect(incident.id) } : undefined}
    ><Tooltip direction="top" offset={[0, -10]}><b>{incident.id}</b> · {incident.location}</Tooltip></Marker>)}
  </MapContainer>;
}
