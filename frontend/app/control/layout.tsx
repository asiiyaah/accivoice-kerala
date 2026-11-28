import type { Metadata } from "next";

export const metadata: Metadata = { title: "AcciVoice Police · Control Room" };

export default function ControlRoot({ children }: { children: React.ReactNode }) {
  return <div className="min-h-dvh bg-night text-white">{children}</div>;
}
