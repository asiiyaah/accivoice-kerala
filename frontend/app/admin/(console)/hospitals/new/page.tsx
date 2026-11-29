"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import HospitalForm from "@/components/admin/HospitalForm";
import Icon from "@/components/Icon";
import { PageHeader, Panel } from "@/components/control/ui";
import { adminApi } from "@/lib/admin";

export default function NewHospital() {
  const router = useRouter();
  return (
    <>
      <div className="-mx-4 md:-mx-8">
        <PageHeader
          eyebrow={
            <Link href="/admin/hospitals" className="inline-flex items-center gap-1.5 hover:text-white">
              <Icon name="back" className="h-3.5 w-3.5" /> Hospitals
            </Link>
          }
          title="Add hospital"
        />
      </div>
      <Panel className="mt-6">
        <HospitalForm
          submitLabel="Create hospital"
          onSubmit={async (input) => {
            const h = await adminApi.createHospital(input);
            router.replace(`/admin/hospitals/${h.id}`);
          }}
        />
      </Panel>
    </>
  );
}
