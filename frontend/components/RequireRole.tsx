"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import ChangePasswordGate from "@/components/ChangePasswordGate";
import { type Role, useAuth } from "@/lib/auth";
import { setActiveRole } from "@/lib/session";

/**
 * Renders children only when signed in for `role`; otherwise sends the user to
 * that role's login page and returns them here afterwards.
 * Sessions are per role, so signing in elsewhere never grants access here.
 */
export default function RequireRole({
  role,
  loginPath,
  children,
}: {
  role: Role;
  loginPath: string;
  children: React.ReactNode;
}) {
  // API calls made from this area carry this role's token.
  setActiveRole(role);
  const { user, ready } = useAuth(role);
  const router = useRouter();
  const path = usePathname();

  useEffect(() => {
    if (ready && !user) router.replace(`${loginPath}?next=${encodeURIComponent(path)}`);
  }, [ready, user, loginPath, path, router]);

  if (!ready || !user) {
    return (
      <div className="grid min-h-dvh place-items-center text-sm text-white/40" aria-live="polite">
        Checking access…
      </div>
    );
  }
  // Staff on an admin-issued temporary password must replace it first.
  if (user.mustChangePassword) return <ChangePasswordGate role={role} />;
  return <>{children}</>;
}
