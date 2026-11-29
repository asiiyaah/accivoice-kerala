"use client";

import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import AuthForm from "@/components/AuthForm";
import ReportHeader from "@/components/ReportHeader";
import { ROLE_HOME } from "@/lib/auth";

export default function LoginPage() {
  return (
    <Suspense>
      <Login />
    </Suspense>
  );
}

/** Shared sign-in (the backend's emails link here). Each role lands in its own area. */
function Login() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next");

  return (
    <main className="flex flex-1 flex-col">
      <ReportHeader back={{ href: "/", label: "Home" }} />
      <section className="mt-8 animate-rise">
        <h1 className="font-display text-[34px] font-bold leading-[1.05] tracking-tight">Sign in</h1>
        <p className="mt-1.5 text-ink-2">Reporters, police, hospital staff and admins all sign in here.</p>
        <div className="mt-6 rounded-3xl border border-line bg-card p-5">
          <AuthForm
            initialEmail={params.get("email") ?? ""}
            onDone={(u) =>
              router.replace(next && next.startsWith(ROLE_HOME[u.role]) ? next : ROLE_HOME[u.role])
            }
          />
        </div>
        <p className="mt-4 text-center text-xs text-ink-3">
          You never need an account to <b>report</b> an accident.
        </p>
      </section>
    </main>
  );
}
