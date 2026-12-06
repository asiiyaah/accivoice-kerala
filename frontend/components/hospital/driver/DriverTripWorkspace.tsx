"use client";

import { useState } from "react";
import HospitalIntegrationNotice from "@/components/hospital/HospitalIntegrationNotice";

export interface DriverTripView {
  assignmentId: string;
  incidentId: string;
  location: string;
  status: string;
  updatedAt: string;
}

export interface DriverTripAction {
  status: string;
  label: string;
}

/** Presents one server-authorized assignment; never accepts or lists other drivers' trips. */
export default function DriverTripWorkspace({
  trip,
  integrationReady,
  allowedActions,
  onTransition,
  locationSharingAvailable = false,
  onStartLocationSharing,
}: {
  trip: DriverTripView | null;
  integrationReady: boolean;
  allowedActions: readonly DriverTripAction[];
  onTransition: (assignmentId: string, status: string) => Promise<void>;
  locationSharingAvailable?: boolean;
  onStartLocationSharing?: () => void;
}) {
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [complete, setComplete] = useState<string | null>(null);

  if (!integrationReady) {
    return <HospitalIntegrationNotice title="Assigned trips are not connected yet" description="Trip details and progress actions will appear after shared driver authorization and assignment APIs are available." icon="ambulance" />;
  }
  if (!trip) {
    return (
      <div role="status" className="rounded-2xl border border-dashed border-night-line p-6 text-center">
        <h2 className="font-display text-lg font-bold">No active assignment</h2>
        <p className="mt-1 text-sm text-white/45">There is no trip currently assigned to this driver.</p>
      </div>
    );
  }

  async function transition(action: DriverTripAction) {
    if (!trip || pendingAction) return;
    setPendingAction(action.status);
    setError(null);
    setComplete(null);
    try {
      await onTransition(trip.assignmentId, action.status);
      setComplete(`${action.label} updated`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Trip update failed");
    } finally {
      setPendingAction(null);
    }
  }

  return (
    <main className="mx-auto w-full max-w-2xl space-y-4 px-4 py-5 sm:py-8">
      <header>
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/40">Assigned trip</p>
        <h1 className="mt-1 font-display text-2xl font-bold">{trip.incidentId}</h1>
      </header>

      <section className="rounded-2xl border border-night-line bg-night-2 p-4 sm:p-5" aria-label="Trip details">
        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-white/40">Destination</p>
        <p className="mt-1 text-lg font-semibold">{trip.location}</p>
        <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-night-line pt-3 text-sm">
          <div><dt className="text-xs text-white/40">Trip status</dt><dd className="mt-0.5 font-bold">{trip.status}</dd></div>
          <div><dt className="text-xs text-white/40">Last update</dt><dd className="mt-0.5 font-mono text-xs">{trip.updatedAt}</dd></div>
        </dl>
      </section>

      {error && <p role="alert" className="rounded-xl border border-signal/40 bg-signal/10 p-3 text-sm text-red-200">{error}</p>}
      {complete && <p role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-200">{complete}</p>}

      <section aria-label="Trip actions" className="grid gap-2 sm:grid-cols-2">
        {allowedActions.map((action) => (
          <button key={action.status} type="button" disabled={pendingAction !== null} onClick={() => void transition(action)} className="min-h-12 rounded-xl bg-white px-4 py-3 text-sm font-bold text-night disabled:opacity-50">
            {pendingAction === action.status ? "Updating…" : action.label}
          </button>
        ))}
      </section>

      {locationSharingAvailable && onStartLocationSharing && (
        <button type="button" onClick={onStartLocationSharing} className="w-full rounded-xl border border-night-line px-4 py-3 text-sm font-bold text-white/75 hover:bg-white/5">
          Start location sharing
        </button>
      )}
      <p className="text-center text-xs text-white/35">
        Scene arrival and receiving-hospital arrival are separate trip steps. Reporter contact details and identity documents are not shown here.
      </p>
    </main>
  );
}
