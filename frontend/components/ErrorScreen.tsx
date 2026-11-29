"use client";

import Link from "next/link";
import Icon from "./Icon";

/**
 * Branded "not found" / "something went wrong" screen.
 * Light tone for witnesses (always offers 112); dark tone for staff consoles.
 */
export default function ErrorScreen({
  code,
  title,
  message,
  tone = "light",
  home = { href: "/", label: "Go to home" },
  onRetry,
  detail,
}: {
  code: string;
  title: string;
  message: string;
  tone?: "light" | "dark";
  home?: { href: string; label: string };
  onRetry?: () => void;
  detail?: string;
}) {
  const dark = tone === "dark";
  return (
    <main
      className={`grid min-h-dvh place-items-center px-6 py-10 ${dark ? "bg-night text-white" : "grain bg-paper text-ink"}`}
    >
      <div className="w-full max-w-md text-center">
        <p className={`font-mono text-6xl font-bold ${dark ? "text-hazard" : "text-signal"}`}>{code}</p>
        <h1 className="mt-4 font-display text-3xl font-bold tracking-tight">{title}</h1>
        <p className={`mt-2 ${dark ? "text-white/60" : "text-ink-2"}`}>{message}</p>
        {detail && <p className={`mt-2 font-mono text-[11px] ${dark ? "text-white/30" : "text-ink-3"}`}>Ref: {detail}</p>}

        <div className="mt-7 flex flex-wrap justify-center gap-3">
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className={`rounded-xl px-5 py-3 text-sm font-bold ${dark ? "bg-white text-night" : "bg-ink text-white"}`}
            >
              Try again
            </button>
          )}
          <Link
            href={home.href}
            className={`rounded-xl border px-5 py-3 text-sm font-bold ${dark ? "border-night-line hover:bg-white/5" : "border-ink/30 bg-card"}`}
          >
            {home.label}
          </Link>
        </div>

        {!dark && (
          <a
            href="tel:112"
            className="mt-8 flex items-stretch overflow-hidden rounded-xl border border-ink/80 bg-card text-left"
          >
            <span className="hazard w-3 shrink-0" aria-hidden />
            <span className="flex flex-1 items-center justify-between px-4 py-3">
              <span className="text-sm text-ink-2">
                Reporting an emergency?
                <span className="block font-bold text-ink">Call emergency services now</span>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-3 py-2 font-mono text-lg font-bold text-white">
                <Icon name="phone" className="h-4 w-4" /> 112
              </span>
            </span>
          </a>
        )}
      </div>
    </main>
  );
}
