"use client";

import { PageHeader, Panel } from "@/components/control/ui";
import HospitalIntegrationNotice from "@/components/hospital/HospitalIntegrationNotice";
import { useAuth } from "@/lib/auth";

export default function HospitalDashboard() {
  const { user } = useAuth("hospital");

  return (
    <>
      <div className="-mx-4 md:-mx-8">
        <PageHeader eyebrow={user?.hospitalName ?? "Hospital operations"} title="Overview" />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(17rem,0.8fr)]">
        <HospitalIntegrationNotice
          title="Verified incident offers are not connected yet"
          description="The hospital feed will appear here after the server enforces police verification and organization-scoped offers. No incident records are loaded or shown in this workspace until then."
        />

        <Panel title="Operations workspace" className="h-full">
          <ul className="space-y-4 text-sm">
            <li className="flex items-start gap-3">
              <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-white/5 font-mono text-xs text-white/55">1</span>
              <span><b className="text-white/85">Verified offers</b><span className="mt-0.5 block text-xs text-white/45">Waiting for Member 1&apos;s gated offer API.</span></span>
            </li>
            <li className="flex items-start gap-3">
              <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-white/5 font-mono text-xs text-white/55">2</span>
              <span><b className="text-white/85">Fleet and drivers</b><span className="mt-0.5 block text-xs text-white/45">Waiting for shared ownership and membership foundations.</span></span>
            </li>
            <li className="flex items-start gap-3">
              <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-white/5 font-mono text-xs text-white/55">3</span>
              <span><b className="text-white/85">Dispatch history</b><span className="mt-0.5 block text-xs text-white/45">Will use persisted, auditable trip records.</span></span>
            </li>
          </ul>
        </Panel>
      </div>

      <p className="mt-6 text-center text-[11px] text-white/35">
        This workspace shows integration readiness only; it does not simulate incidents, vehicles, drivers, or live activity.
      </p>
    </>
  );
}
