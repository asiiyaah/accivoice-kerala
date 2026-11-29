"use client";

import { useAuth } from "@/lib/auth";
import { districtName } from "@/lib/districts";

/** Pages only the state admin may use (the backend enforces this too). */
export default function StateAdminOnly({ children }: { children: React.ReactNode }) {
  const { user } = useAuth("admin");
  if (user?.district)
    return (
      <div className="mt-10 rounded-2xl border border-night-line bg-night-2 p-6 text-center">
        <p className="font-display text-xl font-bold">State admins only</p>
        <p className="mt-1 text-sm text-white/55">
          You manage {districtName(user.district)} district. This page is for the state-level administrator.
        </p>
      </div>
    );
  return <>{children}</>;
}
