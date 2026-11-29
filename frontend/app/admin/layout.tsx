import type { Metadata } from "next";

export const metadata: Metadata = { title: "AcciVoice Admin" };

export default function AdminRoot({ children }: { children: React.ReactNode }) {
  return <div className="min-h-dvh bg-night text-white">{children}</div>;
}
