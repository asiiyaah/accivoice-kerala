"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { AccidentAnalysis, VehicleDetail } from "@/types/incident";
import { isFresh } from "./locate";

/** The in-progress witness report, shared across the /report screens. */
export interface ReportState {
  transcript: string;
  analysis: AccidentAnalysis | null;
  vehicleDetails: VehicleDetail[];
  incidentId: string | null;
  /** Device position, if the witness shared it. */
  coords: [number, number] | null;
  /** GPS accuracy in metres, and when the position was taken. */
  coordsAccuracy?: number | null;
  coordsAt?: number | null;
  /** Contact details entered after confirming (for tracking updates). */
  contact: { name: string; phone: string; email: string } | null;
}

const EMPTY: ReportState = { transcript: "", analysis: null, vehicleDetails: [], incidentId: null, coords: null, contact: null };
const KEY = "accivoice.report";

interface ReportContextValue {
  report: ReportState;
  ready: boolean; // true once sessionStorage has been read
  update: (patch: Partial<ReportState>) => void;
  reset: () => void;
}

const ReportContext = createContext<ReportContextValue | null>(null);

export function ReportProvider({ children }: { children: React.ReactNode }) {
  const [report, setReport] = useState<ReportState>(EMPTY);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(KEY);
      if (saved) setReport({ ...EMPTY, ...JSON.parse(saved) });
    } catch {
      /* ignore corrupt storage */
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (ready) sessionStorage.setItem(KEY, JSON.stringify(report));
  }, [report, ready]);

  const update = useCallback(
    (patch: Partial<ReportState>) => setReport((r) => ({ ...r, ...patch })),
    [],
  );
  // Keep the device location for a new report only while it's recent: an old position could be
  // somewhere else entirely. A fresh one is requested when the witness starts speaking.
  const reset = useCallback(
    () =>
      setReport((r) =>
        isFresh(r.coordsAt) ? { ...EMPTY, coords: r.coords, coordsAccuracy: r.coordsAccuracy, coordsAt: r.coordsAt } : EMPTY,
      ),
    [],
  );

  return (
    <ReportContext.Provider value={{ report, ready, update, reset }}>
      {children}
    </ReportContext.Provider>
  );
}

export function useReport() {
  const ctx = useContext(ReportContext);
  if (!ctx) throw new Error("useReport must be used inside <ReportProvider>");
  return ctx;
}
