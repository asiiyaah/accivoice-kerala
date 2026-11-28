import type { Metadata } from "next";
import Sidebar from "@/components/control/Sidebar";

export const metadata: Metadata = { title: "AcciVoice Control Room" };

/** Desktop-first emergency operations shell. */
export default function ControlLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-night text-white lg:flex">
      <Sidebar />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
