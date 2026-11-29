"use client";

import { useRouter } from "next/navigation";
import RequireRole from "@/components/RequireRole";
import { useAuth } from "@/lib/auth";

/** Placeholder until the admin console (hospitals & hospital users) is built. */
export default function AdminHome() {
  return (
    <RequireRole role="admin" loginPath="/login">
      <Placeholder />
    </RequireRole>
  );
}

function Placeholder() {
  const { user, logout } = useAuth("admin");
  const router = useRouter();
  return (
    <main className="grid min-h-dvh place-items-center px-6 text-center">
      <div className="max-w-sm">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-white/40">AcciVoice Admin</p>
        <h1 className="mt-2 font-display text-3xl font-bold">Signed in as {user?.name}</h1>
        <p className="mt-2 text-sm text-white/55">Hospital and user management is coming next.</p>
        <div className="mt-6 flex justify-center gap-3">
          <button
            type="button"
            onClick={() => {
              logout();
              router.replace("/login");
            }}
            className="rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-night"
          >
            Log out
          </button>
        </div>
      </div>
    </main>
  );
}
