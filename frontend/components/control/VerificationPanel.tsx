"use client";

import { useState } from "react";
import Icon from "@/components/Icon";
import type { Incident, RejectReason } from "@/types/incident";

const REASONS: { key: RejectReason; label: string }[] = [
  { key: "FALSE_REPORT", label: "False report" },
  { key: "DUPLICATE", label: "Duplicate" },
  { key: "OTHER", label: "Other" },
];

/**
 * Police-first flow: every report starts unverified. Police verify it (or reject a false /
 * duplicate one, which withdraws any hospital pre-alert).
 */
export default function VerificationPanel({
  incident,
  busy,
  onVerify,
  onReject,
}: {
  incident: Incident;
  busy: boolean;
  onVerify: () => void;
  onReject: (reason: RejectReason, note: string) => void;
}) {
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState<RejectReason>("FALSE_REPORT");
  const [note, setNote] = useState("");
  const v = incident.verification_status;

  if (v === "REJECTED") {
    const closed = [...(incident.timeline ?? [])].reverse().find((e) => e.code === "REPORT_REJECTED" || e.event.startsWith("Report closed by police"));
    return (
      <div className="mb-6 rounded-2xl border border-night-line bg-white/[0.03] p-4 text-sm text-white/70">
        <b className="text-white">Report rejected.</b> {closed?.event ?? "Closed by police."} No further response is possible.
      </div>
    );
  }
  if (v !== "PENDING") return null;

  const preAlerted = incident.hospital_status === "NOTIFIED" || incident.hospital_status === "ACCEPTED";
  const hospital = incident.selected_hospital ?? incident.hospital?.name;

  return (
    <section aria-label="Verify this report" className="mb-6 overflow-hidden rounded-2xl border border-hazard/50 bg-hazard/[0.07]">
      <div className="hazard h-1.5" aria-hidden />
      <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="text-sm text-white/75">
          <p className="font-display text-lg font-bold text-hazard">Unverified report — check it first</p>
          <p className="mt-1">
            {preAlerted ? (
              <>
                <b className="text-white">{hospital ?? "The nearest hospital"}</b> was pre-alerted because an injury was reported.
                It can get ready while you verify.
              </>
            ) : (
              <>No hospital has been contacted — no injury was reported. Verify it, or request a hospital if someone is hurt.</>
            )}{" "}
            Dispatching officers also verifies it.
          </p>
          <p className="mt-2.5 flex flex-wrap items-center gap-2">
            <span className="text-white/55">Call the witness to check:</span>
            <WitnessContact incident={incident} />
          </p>
        </div>
        {!rejecting && (
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={onVerify}
              className="inline-flex items-center gap-2 rounded-xl bg-go px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
            >
              <Icon name="check" className="h-4 w-4" strokeWidth={2.6} /> Verify report
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setRejecting(true)}
              className="rounded-xl border border-night-line px-4 py-2.5 text-sm font-bold text-white/80 hover:bg-white/5 disabled:opacity-50"
            >
              Reject…
            </button>
          </div>
        )}
      </div>
      {rejecting && (
        <div className="border-t border-hazard/30 p-4">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-white/50">Why reject it?</p>
          <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="Reason">
            {REASONS.map((r) => (
              <button
                key={r.key}
                type="button"
                role="radio"
                aria-checked={reason === r.key}
                onClick={() => setReason(r.key)}
                className={`rounded-lg px-3 py-2 text-sm font-semibold ${reason === r.key ? "bg-white text-night" : "border border-night-line text-white/70"}`}
              >
                {r.label}
              </button>
            ))}
          </div>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={500}
            placeholder="Note (optional) — e.g. same crash as ACC-1022"
            aria-label="Rejection note"
            className="mt-3 w-full rounded-xl border border-night-line bg-night px-3 py-2.5 text-sm text-white outline-none placeholder:text-white/30 focus:border-white/40"
          />
          <p className="mt-2 text-xs text-white/50">
            {preAlerted ? "This closes the report and withdraws the hospital pre-alert." : "This closes the report."}
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => onReject(reason, note)}
              className="rounded-xl bg-signal px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
            >
              Reject report
            </button>
            <button type="button" onClick={() => setRejecting(false)} className="px-3 py-2 text-sm font-semibold text-white/60">
              Cancel
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

/** The witness's name and phone for police (live: `witness`; demo mode: stored reporter fields). */
export function witnessOf(incident: Incident): { name: string; phone?: string | null } | null {
  if (incident.witness) return incident.witness;
  if (incident.reporter_name || incident.reporter_phone)
    return { name: incident.reporter_name ?? "Witness", phone: incident.reporter_phone };
  return null;
}

const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;

/** "Athira · +91 98470 12345 [Call]" — tap to call the witness back. */
export function WitnessContact({ incident, compact }: { incident: Incident; compact?: boolean }) {
  const w = witnessOf(incident);
  if (!w) return <span className="text-white/45">Not available</span>;
  return (
    <span className={`inline-flex flex-wrap items-center gap-x-2 gap-y-1 ${compact ? "" : "text-sm"}`}>
      <b className="text-white">{w.name}</b>
      {w.phone && (
        <>
          <span className="font-mono text-white/70">{w.phone}</span>
          <a
            href={telHref(w.phone)}
            className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-night hover:bg-white/90"
          >
            <Icon name="phone" className="h-3.5 w-3.5" /> Call
          </a>
        </>
      )}
    </span>
  );
}

/** Small header chip: Unverified / Verified / Rejected. */
export function VerificationChip({ status }: { status?: Incident["verification_status"] }) {
  if (!status) return null;
  const cls =
    status === "PENDING" ? "bg-hazard/15 text-hazard" : status === "VERIFIED" ? "bg-emerald-500/15 text-emerald-300" : "bg-white/10 text-white/60";
  const text = status === "PENDING" ? "Unverified" : status === "VERIFIED" ? "Verified" : "Rejected";
  return <span className={`rounded-md px-2 py-1 text-[11px] font-bold uppercase tracking-wider ${cls}`}>{text}</span>;
}
