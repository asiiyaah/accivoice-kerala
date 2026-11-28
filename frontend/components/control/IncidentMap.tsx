"use client";

import { useEffect, useRef, useState } from "react";
import { KOCHI_CENTER } from "@/lib/geo";
import { useFacilities } from "@/lib/hooks";
import type { Facility, Incident, Priority } from "@/types/incident";

const API_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

type MapMarker = { setMap(map: GoogleMap | null): void; addListener(event: string, callback: () => void): void };
type GoogleMap = {
  fitBounds(bounds: unknown, padding?: number): void;
  setCenter(point: { lat: number; lng: number }): void;
  setZoom(zoom: number): void;
};
type GoogleMapsApi = {
  maps: {
    Map: new (element: HTMLElement, options: Record<string, unknown>) => GoogleMap;
    Marker: new (options: Record<string, unknown>) => MapMarker;
    InfoWindow: new (options: { content: HTMLElement }) => { open(options: { map: GoogleMap; anchor: MapMarker }): void };
    LatLngBounds: new () => { extend(point: { lat: number; lng: number }): void };
  };
};

declare global {
  interface Window { google?: GoogleMapsApi }
}

let mapsApiPromise: Promise<GoogleMapsApi> | undefined;

function loadGoogleMaps(): Promise<GoogleMapsApi> {
  if (window.google?.maps) return Promise.resolve(window.google);
  if (!mapsApiPromise) {
    mapsApiPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(API_KEY!)}&v=weekly`;
      script.async = true;
      script.defer = true;
      script.onload = () => window.google?.maps ? resolve(window.google) : reject(new Error("Google Maps did not load"));
      script.onerror = () => reject(new Error("Google Maps could not load. Check the API key and enabled APIs."));
      document.head.appendChild(script);
    });
  }
  return mapsApiPromise;
}

const PRIORITY_COLOR: Record<Priority, string> = {
  CRITICAL: "#a855f7", HIGH: "#e2321f", MEDIUM: "#f3b10a", LOW: "#9ca3af",
};
const FACILITY_COLOR: Record<Facility["type"], string> = {
  hospital: "#0e7a4b", ambulance: "#1f5fbf", police: "#475569",
};
const glyph: Record<Facility["type"], string> = { hospital: "H", ambulance: "A", police: "P" };

function infoContent(title: string, subtitle?: string) {
  const root = document.createElement("div");
  root.style.cssText = "padding:4px 6px;color:#171717;font:14px sans-serif";
  const heading = document.createElement("strong");
  heading.textContent = title;
  root.appendChild(heading);
  if (subtitle) {
    const detail = document.createElement("div");
    detail.textContent = subtitle;
    root.appendChild(detail);
  }
  return root;
}

export default function IncidentMap({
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
  const host = useRef<HTMLDivElement>(null);
  const map = useRef<GoogleMap | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const facilities = useFacilities();

  useEffect(() => {
    if (!API_KEY) {
      setError("Add NEXT_PUBLIC_GOOGLE_MAPS_API_KEY to frontend/.env.local to display Google Maps.");
      return;
    }
    let alive = true;
    loadGoogleMaps().then((google) => {
      if (!alive || !host.current) return;
      map.current = new google.maps.Map(host.current, {
        center: focus ? { lat: focus[0], lng: focus[1] } : { lat: KOCHI_CENTER[0], lng: KOCHI_CENTER[1] },
        zoom: 12,
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: true,
        styles: [
          { elementType: "geometry", stylers: [{ color: "#242424" }] },
          { elementType: "labels.text.stroke", stylers: [{ color: "#242424" }] },
          { elementType: "labels.text.fill", stylers: [{ color: "#bdbdbd" }] },
          { featureType: "road", elementType: "geometry", stylers: [{ color: "#383838" }] },
          { featureType: "water", elementType: "geometry", stylers: [{ color: "#101820" }] },
        ],
      });
      setReady(true);
    }).catch((e: unknown) => alive && setError(e instanceof Error ? e.message : "Google Maps could not load."));
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!ready || !map.current || !window.google?.maps) return;
    const google = window.google;
    const currentMap = map.current;
    const markers: MapMarker[] = [];
    const located = incidents.filter((incident) => incident.latitude != null && incident.longitude != null);
    const points = located.map((incident) => ({ lat: incident.latitude!, lng: incident.longitude! }));

    if (showFacilities) {
      facilities.filter((facility) => !facilityTypes || facilityTypes.includes(facility.type)).forEach((facility) => {
        const marker = new google.maps.Marker({
          map: currentMap,
          position: { lat: facility.latitude, lng: facility.longitude },
          title: facility.name,
          label: { text: glyph[facility.type], color: "#fff", fontWeight: "700" },
          icon: { path: 0, scale: 10, fillColor: FACILITY_COLOR[facility.type], fillOpacity: 1, strokeColor: "#fff", strokeWeight: 2 },
        });
        marker.addListener("click", () => new google.maps.InfoWindow({ content: infoContent(facility.name, facility.type) }).open({ map: currentMap, anchor: marker }));
        markers.push(marker);
      });
    }

    located.forEach((incident) => {
      const color = incident.status === "RESOLVED" ? "#6b7280" : PRIORITY_COLOR[incident.priority] ?? "#e2321f";
      const marker = new google.maps.Marker({
        map: currentMap,
        position: { lat: incident.latitude!, lng: incident.longitude! },
        title: `${incident.id} · ${incident.location}`,
        label: { text: "!", color: "#fff", fontWeight: "700" },
        icon: { path: 0, scale: incident.id === selectedId ? 13 : 10, fillColor: color, fillOpacity: 1, strokeColor: "#fff", strokeWeight: incident.id === selectedId ? 3 : 1.5 },
        zIndex: incident.id === selectedId ? 1000 : 500,
      });
      marker.addListener("click", () => {
        new google.maps.InfoWindow({ content: infoContent(incident.id, incident.location) }).open({ map: currentMap, anchor: marker });
        onSelect?.(incident.id);
      });
      markers.push(marker);
    });

    if (focus) {
      currentMap.setCenter({ lat: focus[0], lng: focus[1] });
      currentMap.setZoom(14);
    } else if (points.length > 1) {
      const bounds = new google.maps.LatLngBounds();
      points.forEach((point) => bounds.extend(point));
      currentMap.fitBounds(bounds, 40);
    } else if (points.length === 1) {
      currentMap.setCenter(points[0]);
      currentMap.setZoom(14);
    }
    return () => markers.forEach((marker) => marker.setMap(null));
  }, [ready, incidents, facilities, selectedId, focus, showFacilities, facilityTypes, onSelect]);

  return <div ref={host} className={className} style={{ background: "#1c1914" }}>
    {error && <div className="grid h-full place-items-center p-6 text-center text-sm text-white/70">{error}</div>}
  </div>;
}
