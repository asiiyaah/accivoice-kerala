"use client";

import { useEffect, useState } from "react";
import DistrictSelect from "@/components/admin/DistrictSelect";
import { PageHeader } from "@/components/control/ui";
import { type AuditEntry, adminApi } from "@/lib/admin";
import { useAuth } from "@/lib/auth";
import { districtName } from "@/lib/districts";

const ACTION_LABEL: Record<string, string> = {
  "hospital.created": "Hospital added",
  "hospital.updated": "Hospital edited",
  "hospital.activated": "Hospital activated",
  "hospital.deactivated": "Hospital deactivated",
  "hospital_user.created": "Hospital user created",
  "hospital_user.updated": "Hospital user edited",
  "hospital_user.activated": "Hospital user activated",
  "hospital_user.deactivated": "Hospital user deactivated",
  "hospital_user.password_reset": "Hospital user password reset",
  "district_admin.created": "District admin created",
  "district_admin.updated": "District admin edited",
  "district_admin.activated": "District admin activated",
  "district_admin.deactivated": "District admin deactivated",
  "district_admin.password_reset": "District admin password reset",
  "police_user.created": "Police account created",
  "police_user.updated": "Police account edited",
  "police_user.activated": "Police account activated",
  "police_user.deactivated": "Police account deactivated",
  "police_user.password_reset": "Police password reset",
  "staff.identity_linked": "Sign-in identity linked",
};

const fmtValue = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : typeof v === "boolean" ? (v ? "yes" : "no") : String(v));

function Changes({ changes }: { changes: Record<string, unknown> }) {
  const entries = Object.entries(changes);
  if (!entries.length) return <span className="text-white/30">—</span>;
  return (
    <ul className="space-y-0.5">
      {entries.map(([field, c]) => (
        <li key={field}>
          <span className="text-white/45">{field.replace(/_/g, " ")}:</span>{" "}
          {c === "changed" ? (
            <span className="text-white/70">changed</span>
          ) : typeof c === "object" && c !== null && "to" in c ? (
            <>
              <span className="text-white/45 line-through decoration-white/20">{fmtValue((c as { from?: unknown; to: unknown }).from)}</span>{" "}
              → <span className="text-white">{fmtValue((c as { to: unknown }).to)}</span>
            </>
          ) : (
            <span>{fmtValue(c)}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Who changed what, when — newest first. District admins see their district only. */
export default function AuditLogPage() {
  const { user } = useAuth("admin");
  const stateAdmin = !user?.district;
  const [district, setDistrict] = useState("");
  const [entries, setEntries] = useState<AuditEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setEntries(null);
    adminApi
      .auditLog(district || null)
      .then((e) => (setEntries(e), setError(null)))
      .catch((e) => setError(e instanceof Error ? e.message : "Couldn't load the audit log"));
  }, [district]);

  return (
    <>
      <div className="-mx-4 md:-mx-8">
        <PageHeader
          eyebrow={stateAdmin ? "All districts" : `${districtName(user?.district)} district`}
          title="Audit log"
          right={stateAdmin ? <DistrictSelect value={district} onChange={setDistrict} allLabel="All districts" label="Filter by district" /> : undefined}
        />
      </div>
      <p className="mt-4 text-xs text-white/40">
        Every administrative change is recorded with who made it. Passwords are never stored here — only that they changed.
      </p>
      {error && <p role="alert" className="mt-4 rounded-xl border border-signal/40 bg-signal/10 p-3 text-sm text-red-200">{error}</p>}

      {entries === null && !error ? (
        <p className="mt-10 text-center text-sm text-white/40">Loading…</p>
      ) : entries && entries.length === 0 ? (
        <p className="mt-10 rounded-2xl border border-dashed border-night-line p-8 text-center text-sm text-white/40">No changes recorded yet.</p>
      ) : (
        entries && (
          <div className="mt-4 overflow-x-auto rounded-2xl border border-night-line">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-night-2 text-[11px] font-bold uppercase tracking-[0.12em] text-white/45">
                <tr>
                  <th className="px-4 py-3">When</th>
                  <th className="px-4 py-3">Who</th>
                  <th className="px-4 py-3">What</th>
                  <th className="px-4 py-3">District</th>
                  <th className="px-4 py-3">Changes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-night-line">
                {entries.map((e) => (
                  <tr key={e.id} className="align-top">
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-white/60">
                      {new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(e.created_at) ? e.created_at : `${e.created_at}Z`).toLocaleString([], {
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </td>
                    <td className="px-4 py-3">
                      <span className="block font-semibold">{e.actor_email}</span>
                      <span className="text-[11px] text-white/40">{e.actor_role === "DISTRICT_ADMIN" ? "District admin" : e.actor_role === "ADMIN" ? "State admin" : e.actor_role}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="block font-semibold">{ACTION_LABEL[e.action] ?? e.action}</span>
                      <span className="text-[11px] text-white/40">
                        {e.target_type} #{e.target_id}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-sky-300">{e.district ? districtName(e.district) : "State"}</td>
                    <td className="px-4 py-3 text-xs">
                      <Changes changes={e.changes} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}
    </>
  );
}
