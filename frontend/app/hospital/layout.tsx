import type { Metadata } from "next";

export const metadata: Metadata = { title: "AcciVoice Hospital" };

export default function HospitalRoot({ children }: { children: React.ReactNode }) {
  return <div className="min-h-dvh bg-night text-white">{children}</div>;
}
