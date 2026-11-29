import type { Metadata, Viewport } from "next";
import { AuthProvider } from "@/lib/auth";
import { ReportProvider } from "@/lib/report-store";
import "./globals.css";

export const metadata: Metadata = {
  title: "AcciVoice Kerala",
  description: "See an accident. Speak naturally. Get the right help moving.",
  applicationName: "AcciVoice Kerala",
  // iPhone "Add to Home Screen": full screen, short name under the icon.
  appleWebApp: { capable: true, title: "AcciVoice", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f4efe6",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh bg-paper font-sans text-ink antialiased">
        <AuthProvider>
          <ReportProvider>{children}</ReportProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
