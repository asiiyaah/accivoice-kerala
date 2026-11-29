"use client";

import Link from "next/link";
import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import AuthForm from "@/components/AuthForm";
import Icon from "@/components/Icon";
import { DEMO_ACCOUNTS, useAuth } from "@/lib/auth";

const safeNext = (n: string | null) => (n && n.startsWith("/hospital") ? n : "/hospital");

export default function HospitalLoginPage() {
  return (
    <Suspense>
      <HospitalLogin />
    </Suspense>
  );
}

function HospitalLogin() {
  const router = useRouter();
  const params = useSearchParams();
  const { user, ready } = useAuth("hospital");
  const next = safeNext(params.get("next"));

  useEffect(() => {
    if (ready && user?.role === "hospital") router.replace(next);
  }, [ready, user, next, router]);

  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="w-full max-w-sm">
        <Link href="/" className="mb-8 inline-flex items-center gap-1.5 text-sm font-semibold text-white/55 hover:text-white">
          <Icon name="back" className="h-4 w-4" /> AcciVoice home
        </Link>
        <div className="mb-6 flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-go text-white">
            <Icon name="hospital" className="h-6 w-6" strokeWidth={2.2} />
          </span>
          <div className="leading-tight">
            <p className="font-display text-2xl font-bold">AcciVoice Hospital</p>
            <p className="text-xs text-white/45">Emergency desk sign-in</p>
          </div>
        </div>
        <div className="rounded-3xl border border-night-line bg-night-2 p-6">
          <AuthForm role="hospital" tone="dark" demoEmail={DEMO_ACCOUNTS.hospital} onDone={() => router.replace(next)} />
        </div>
        <p className="mt-4 text-center text-xs text-white/35">
          Hospital accounts are created by the AcciVoice admin.
        </p>
      </div>
    </main>
  );
}
