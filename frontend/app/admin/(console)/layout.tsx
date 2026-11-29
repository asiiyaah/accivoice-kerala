"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import Icon from "@/components/Icon";
import RequireRole from "@/components/RequireRole";
import { USE_MOCK } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { districtName } from "@/lib/districts";

/** Tabs; `state` = only the state admin (all districts) sees it. */
const NAV = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/hospitals", label: "Hospitals" },
  { href: "/admin/police", label: "Police", state: true },
  { href: "/admin/district-admins", label: "District admins", state: true },
  { href: "/admin/audit", label: "Audit log" },
];

/** Admin console: system overview and hospital management. */
export default function AdminConsole({ children }: { children: React.ReactNode }) {
  return (
    <RequireRole role="admin" loginPath="/login">
      <TopBar />
      <main className="mx-auto w-full max-w-6xl px-4 pb-12 md:px-8">{children}</main>
    </RequireRole>
  );
}

function TopBar() {
  const { user, logout } = useAuth("admin");
  const router = useRouter();
  const path = usePathname();
  return (
    <header className="sticky top-0 z-[1100] border-b border-night-line bg-[#0b0a08]/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-8">
        <div className="contents md:flex md:min-w-0 md:items-center md:gap-5">
          <Link href="/admin" className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-[10px] bg-white text-night">
              <Icon name="police" className="h-5 w-5" strokeWidth={2.2} />
            </span>
            <span className="leading-none">
              <span className="block font-display text-[17px] font-bold tracking-tight">AcciVoice</span>
              <span className="mt-0.5 block text-[10px] font-bold uppercase tracking-[0.22em] text-white/40">Admin</span>
            </span>
          </Link>
          <nav className="order-last -mx-1 flex w-full gap-1 overflow-x-auto px-1 pb-1 md:order-none md:mx-0 md:w-auto md:p-0" aria-label="Admin">
            {NAV.filter((n) => !n.state || !user?.district).map((n) => {
              const on = n.href === "/admin" ? path === "/admin" : path.startsWith(n.href);
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  aria-current={on ? "page" : undefined}
                  className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold ${on ? "bg-white text-night" : "text-white/60 hover:text-white"}`}
                >
                  {n.label}
                </Link>
              );
            })}
          </nav>
        </div>
        <div className="flex items-center gap-3">
          {USE_MOCK && (
            <span className="rounded-full border border-hazard/40 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-hazard">
              Demo data
            </span>
          )}
          <span
            className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${
              user?.district ? "bg-sky-500/15 text-sky-300" : "bg-white/10 text-white/70"
            }`}
            title={user?.district ? "You manage this district only" : "You manage every district"}
          >
            {user?.district ? `${districtName(user.district)} district admin` : "State admin · all districts"}
          </span>
          <span className="hidden text-right text-xs sm:block">
            <span className="block font-semibold">{user?.name}</span>
            <span className="text-white/40">{user?.email}</span>
          </span>
          <button
            type="button"
            onClick={() => {
              logout();
              router.replace("/login");
            }}
            className="rounded-xl border border-night-line px-3 py-2 text-xs font-bold hover:bg-white/5"
          >
            Log out
          </button>
        </div>
      </div>
    </header>
  );
}
