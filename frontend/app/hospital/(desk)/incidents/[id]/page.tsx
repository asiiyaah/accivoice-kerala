import Link from "next/link";
import Icon from "@/components/Icon";
import HospitalIntegrationNotice from "@/components/hospital/HospitalIntegrationNotice";

export default function HospitalIncidentIntegrationPending() {
  return (
    <div className="mx-auto max-w-3xl py-8">
      <Link href="/hospital" className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-white/55 hover:text-white">
        <Icon name="arrow" className="h-4 w-4 rotate-180" />
        Overview
      </Link>
      <HospitalIntegrationNotice
        title="Incident details are temporarily unavailable"
        description="Incident details and response actions will be enabled when the verified-only, organization-scoped hospital API is ready."
      />
    </div>
  );
}
