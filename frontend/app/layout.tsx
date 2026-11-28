import type { Metadata, Viewport } from "next";
import { Anek_Malayalam, JetBrains_Mono, Manrope } from "next/font/google";
import { AuthProvider } from "@/lib/auth";
import { ReportProvider } from "@/lib/report-store";
import "./globals.css";

const anek = Anek_Malayalam({ subsets: ["latin", "malayalam"], variable: "--font-anek" });
const body = Manrope({ subsets: ["latin"], variable: "--font-body" });
const mono = JetBrains_Mono({ subsets: ["latin"], weight: ["500", "700"], variable: "--font-jetbrains" });

export const metadata: Metadata = {
  title: "AcciVoice Kerala",
  description: "See an accident. Speak naturally. Get the right help moving.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f4efe6",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${anek.variable} ${body.variable} ${mono.variable}`}>
      <body className="min-h-dvh bg-paper font-sans text-ink antialiased">
        <AuthProvider>
          <ReportProvider>{children}</ReportProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
