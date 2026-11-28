"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { type Role, useAuth } from "@/lib/auth";

const HOME: Record<Role, string> = {
  reporter: "/reporter",
  police: "/control",
  hospital: "/hospital",
  admin: "/admin",
};

/** Renders children only for `role`; otherwise redirects to login or shows "no access". */
export default function RequireRole({
  role,
  loginPath,
  children,
}: {
  role: Role;
  loginPath: string;
  children: React.ReactNode;
}) {
  const { user, ready, logout } = useAuth();
  const router = useRouter();
  const path = usePathname();

  useEffect(() => {
    if (ready && !user) router.replace(`${loginPath}?next=${encodeURIComponent(path)}`);
  }, [ready, user, loginPath, path, router]);

  if (!ready || !user) {
    return <div className="grid min-h-dvh place-items-center text-sm text-white/40">Checking access…</div>;
  }

  if (user.role !== role) {
    return (
      <div className="grid min-h-dvh place-items-center px-6 text-center">
        <div className="max-w-sm">
          <p className="font-mono text-5xl font-bold text-hazard">403</p>
          <h1 className="mt-3 font-display text-2xl font-bold">You don&apos;t have access to this page</h1>
          <p className="mt-2 text-sm text-white/55">
            You&apos;re signed in as <b>{user.email}</b> ({user.role}).
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link href={HOME[user.role]} className="rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-night">
              Go to my dashboard
            </Link>
            <button
              type="button"
              onClick={() => {
                logout();
                router.replace(loginPath);
              }}
              className="rounded-xl border border-night-line px-4 py-2.5 text-sm font-bold"
            >
              Switch account
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
