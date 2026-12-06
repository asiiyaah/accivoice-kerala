"use client";

import { useState } from "react";

/** UI shape only. Persisted ownership and canonical status values come from the shared API. */
export interface AmbulanceFormValue {
  registration: string;
  type: string;
  operationalStatus: string;
  availability: string;
}

export interface AmbulanceRecord extends AmbulanceFormValue {
  id: string;
}

export function AmbulanceUnitCard({ unit }: { unit: AmbulanceRecord }) {
  return (
    <article className="rounded-2xl border border-night-line bg-night-2 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-mono text-sm font-bold text-white">{unit.registration}</h3>
          <p className="mt-1 text-sm text-white/55">{unit.type}</p>
        </div>
        <span className="rounded-lg border border-night-line px-2.5 py-1 text-[11px] font-bold text-white/70">
          {unit.availability}
        </span>
      </div>
      <p className="mt-4 border-t border-night-line pt-3 text-xs text-white/50">
        Operational status <b className="ml-1 text-white/75">{unit.operationalStatus}</b>
      </p>
    </article>
  );
}

/** Reusable form. Status options must be supplied by the agreed backend contract. */
export function AmbulanceForm({
  initial,
  operationalStatusOptions,
  availabilityOptions,
  onSave,
}: {
  initial?: AmbulanceFormValue;
  operationalStatusOptions: readonly string[];
  availabilityOptions: readonly string[];
  onSave: (value: AmbulanceFormValue) => Promise<void>;
}) {
  const [value, setValue] = useState<AmbulanceFormValue>(initial ?? {
    registration: "",
    type: "",
    operationalStatus: "",
    availability: "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const input = "w-full rounded-xl border border-night-line bg-night px-3 py-2.5 text-sm text-white outline-none focus:border-white/60";

  const update = (key: keyof AmbulanceFormValue, next: string) => {
    setSaved(false);
    setValue((current) => ({ ...current, [key]: next }));
  };

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!value.registration.trim() || !value.type.trim() || !value.operationalStatus || !value.availability || busy) return;
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      await onSave({ ...value, registration: value.registration.trim(), type: value.type.trim() });
      setSaved(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save ambulance details");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-xs font-bold text-white/70">
          Registration number
          <input value={value.registration} onChange={(event) => update("registration", event.target.value)} className={`${input} mt-1.5`} autoComplete="off" />
        </label>
        <label className="text-xs font-bold text-white/70">
          Ambulance type
          <input value={value.type} onChange={(event) => update("type", event.target.value)} className={`${input} mt-1.5`} />
        </label>
        <label className="text-xs font-bold text-white/70">
          Operational status
          <select value={value.operationalStatus} onChange={(event) => update("operationalStatus", event.target.value)} className={`${input} mt-1.5`} required>
            <option value="">Select status</option>
            {operationalStatusOptions.map((status) => <option key={status} value={status}>{status}</option>)}
          </select>
        </label>
        <label className="text-xs font-bold text-white/70">
          Availability
          <select value={value.availability} onChange={(event) => update("availability", event.target.value)} className={`${input} mt-1.5`} required>
            <option value="">Select availability</option>
            {availabilityOptions.map((status) => <option key={status} value={status}>{status}</option>)}
          </select>
        </label>
      </div>
      <p className="text-xs leading-relaxed text-white/40">
        Operational condition and assignment availability are separate fields. Availability options must come from the approved server contract.
      </p>
      {error && <p role="alert" className="rounded-xl border border-signal/40 bg-signal/10 p-3 text-sm text-red-200">{error}</p>}
      <div className="flex items-center gap-3">
        <button type="submit" disabled={busy || !value.registration.trim() || !value.type.trim() || !value.operationalStatus || !value.availability} className="rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-night disabled:opacity-40">
          {busy ? "Saving…" : "Save ambulance"}
        </button>
        {saved && <span role="status" className="text-sm text-emerald-300">Saved</span>}
      </div>
    </form>
  );
}
