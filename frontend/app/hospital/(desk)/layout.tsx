"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import Icon from "@/components/Icon";
import RequireRole from "@/components/RequireRole";
import HospitalWorkspaceNav from "@/components/hospital/HospitalWorkspaceNav";
import { useAuth } from "@/lib/auth";

/** Hospital emergency desk: compact top bar, no sidebar — one job, done fast. */
export default function HospitalDesk({ children }: { children: React.ReactNode }) {
  return (
    <RequireRole role="hospital" loginPath="/hospital/login">
      <TopBar />
      <main className="mx-auto w-full max-w-6xl px-4 pb-12 md:px-8">{children}</main>
    </RequireRole>
  );
}

function TopBar() {
  const { user, logout } = useAuth("hospital");
  const router = useRouter();
  return (
    <header className="sticky top-0 z-[1100] border-b border-night-line bg-[#0b0a08]/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 md:px-8">
        <Link href="/hospital" className="flex min-w-0 items-center gap-2.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-go text-white">
            <Icon name="hospital" className="h-5 w-5" strokeWidth={2.2} />
          </span>
          <span className="min-w-0 leading-none">
            <span className="block truncate font-display text-[17px] font-bold tracking-tight">{user?.hospitalName ?? user?.name}</span>
            <span className="mt-0.5 block text-[10px] font-bold uppercase tracking-[0.22em] text-white/40">
              AcciVoice · Emergency desk
            </span>
          </span>
        </Link>
        <div className="flex items-center gap-3">
          <span className="hidden text-right text-xs sm:block">
            <span className="block font-semibold">{user?.name}</span>
            <span className="text-white/40">Hospital operator</span>
          </span>
          <button
            type="button"
            onClick={() => {
              logout();
              router.replace("/hospital/login");
            }}
            className="rounded-xl border border-night-line px-3 py-2 text-xs font-bold hover:bg-white/5"
          >
            Log out
          </button>
        </div>
      </div>
      <HospitalWorkspaceNav />
      <div className="hazard h-1 opacity-60" aria-hidden />
    </header>
  );
}
