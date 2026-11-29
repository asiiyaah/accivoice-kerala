import type { MetadataRoute } from "next";

/** Lets phones install AcciVoice as an app (home-screen icon, full screen, no browser bar). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "AcciVoice Kerala",
    short_name: "AcciVoice",
    description: "See an accident. Speak naturally. Get the right help moving.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f4efe6",
    theme_color: "#f4efe6",
    lang: "en-IN",
    categories: ["utilities", "navigation"],
    icons: [
      { src: "/pwa/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/pwa/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/pwa/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    // Long-press the app icon for these.
    shortcuts: [
      { name: "Report accident", short_name: "Report", url: "/report", icons: [{ src: "/pwa/icon-192.png", sizes: "192x192" }] },
      { name: "Police control room", short_name: "Police", url: "/control" },
      { name: "Hospital desk", short_name: "Hospital", url: "/hospital" },
    ],
  };
}
