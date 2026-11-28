import type { Metadata, Viewport } from "next";
import { ReportProvider } from "@/lib/report-store";
import "./globals.css";

export const metadata: Metadata = {
  title: "AcciVoice Kerala",
  description: "See an accident. Speak naturally. Get the right help moving.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#b91c1c",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh bg-slate-50 text-slate-900 antialiased">
        <ReportProvider>
          <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 py-6">
            {children}
          </div>
        </ReportProvider>
      </body>
    </html>
  );
}
