"use client";

import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import AuthForm from "@/components/AuthForm";
import ReportHeader from "@/components/ReportHeader";
import { useAuth } from "@/lib/auth";

export default function ReporterLoginPage() {
  return (
    <Suspense>
      <ReporterLogin />
    </Suspense>
  );
}

/** Only allow same-site relative redirects. */
const safeNext = (n: string | null) => (n && n.startsWith("/") && !n.startsWith("//") ? n : "/reporter");

function ReporterLogin() {
  const router = useRouter();
  const params = useSearchParams();
  const { user, ready } = useAuth("reporter");
  const next = safeNext(params.get("next"));

  useEffect(() => {
    if (ready && user?.role === "reporter") router.replace(next);
  }, [ready, user, next, router]);

  return (
    <main className="flex flex-1 flex-col">
      <ReportHeader back={{ href: "/", label: "Home" }} />
      <section className="mt-8 animate-rise">
        <h1 className="font-display text-[34px] font-bold leading-[1.05] tracking-tight">Track your reports.</h1>
        <p className="mt-1.5 text-ink-2">
          Log in or create an account to see live updates on every accident you&apos;ve reported.
        </p>
        <div className="mt-6 rounded-3xl border border-line bg-card p-5">
          <AuthForm
            role="reporter"
            initialMode={params.get("mode") === "register" ? "register" : "login"}
            initialEmail={params.get("email") ?? ""}
            onDone={() => router.replace(next)}
          />
        </div>
        <p className="mt-4 text-center text-xs text-ink-3">
          You never need an account to <b>report</b> an accident.
        </p>
      </section>
    </main>
  );
}
