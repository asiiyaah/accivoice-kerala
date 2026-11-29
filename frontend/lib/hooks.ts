"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { allFacilities, getIncident, hospitalIncident, hospitalIncidents, listIncidents, nearbyFacilities } from "./api";
import { useAuth } from "./auth";
import type { Facility, FacilityType, Incident, NearbyFacility } from "@/types/incident";

const POLL_MS = 3000;

/** Poll a loader; exposes data, error, last successful update and a manual refresh. */
function usePolling<T>(load: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const loadRef = useRef(load);
  loadRef.current = load;

  const refresh = useCallback(async () => {
    try {
      const d = await loadRef.current();
      setData(d);
      setError(null);
      setUpdatedAt(Date.now());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't reach the server");
    }
  }, []);

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, POLL_MS);
    // Instant refresh when another tab (e.g. the witness app) changes mock data.
    const onStorage = () => refresh();
    window.addEventListener("storage", onStorage);
    return () => {
      clearInterval(t);
      window.removeEventListener("storage", onStorage);
    };
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps

  return { data, error, updatedAt, refresh, setData };
}

export const useIncidents = () => usePolling(listIncidents, []);
export const useIncident = (id: string) => usePolling(() => getIncident(id), [id]);

/** Incidents assigned to the signed-in hospital (the backend filters by hospital). */
export function useHospitalIncidents() {
  const { user } = useAuth("hospital");
  const hospital = user?.hospitalName ?? "";
  return usePolling(() => hospitalIncidents(hospital), [hospital]);
}

export function useHospitalIncident(id: string) {
  const { user } = useAuth("hospital");
  const hospital = user?.hospitalName ?? "";
  return usePolling(() => hospitalIncident(id, hospital), [id, hospital]);
}

/** Re-render every `ms` so relative times stay fresh. */
export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

export const isActive = (i: Incident) => i.status !== "RESOLVED";

/** All facilities (for map markers); loaded once. */
export function useFacilities() {
  const [data, setData] = useState<Facility[]>([]);
  useEffect(() => {
    allFacilities().then(setData).catch(() => setData([]));
  }, []);
  return data;
}

/** Nearest facilities of one type to a point; reloads when the point changes. */
export function useNearby(point: [number, number] | null, type: FacilityType, limit = 3) {
  const [data, setData] = useState<NearbyFacility[] | null>(null);
  const key = point ? point.join() : "";
  useEffect(() => {
    if (!point) return setData([]);
    let alive = true;
    nearbyFacilities(point, type, limit)
      .then((d) => alive && setData(d))
      .catch(() => alive && setData([]));
    return () => {
      alive = false;
    };
  }, [key, type, limit]); // eslint-disable-line react-hooks/exhaustive-deps
  return data;
}

/**
 * The signed-in hospital's display name. Mock accounts carry it; live accounts only
 * have a hospital id, so fall back to the name on its assigned incidents.
 */
export function useHospitalName(incidents?: Incident[] | null) {
  const { user } = useAuth("hospital");
  return user?.hospitalName ?? incidents?.find((i) => i.selected_hospital)?.selected_hospital ?? user?.name ?? "";
}
