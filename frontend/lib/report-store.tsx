"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { AccidentAnalysis } from "@/types/incident";

/** The in-progress witness report, shared across the /report screens. */
export interface ReportState {
  transcript: string;
  analysis: AccidentAnalysis | null;
  incidentId: string | null;
}

const EMPTY: ReportState = { transcript: "", analysis: null, incidentId: null };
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
  const reset = useCallback(() => setReport(EMPTY), []);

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
