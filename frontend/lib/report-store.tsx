"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { AccidentAnalysis } from "@/types/incident";

/** The in-progress witness report, shared across the /report screens. */
export interface ReportState {
  transcript: string;
  analysis: AccidentAnalysis | null;
  incidentId: string | null;
  /** Device position, if the witness shared it. */
  coords: [number, number] | null;
  /** Contact details entered after confirming (for tracking updates). */
  contact: { name: string; phone: string; email: string } | null;
}

const EMPTY: ReportState = { transcript: "", analysis: null, incidentId: null, coords: null, contact: null };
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
  // Keep the device location across reports — it rarely changes mid-session.
  const reset = useCallback(() => setReport((r) => ({ ...EMPTY, coords: r.coords })), []);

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
