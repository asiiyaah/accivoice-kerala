"use client";

import { useEffect, useState } from "react";

/** Unmissable warning when the device loses connection. */
export default function OfflineBanner() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);
  if (online) return null;
  return (
    <div role="alert" className="sticky top-0 z-50 flex items-center justify-center gap-2 bg-hazard px-4 py-2.5 text-center text-sm font-bold text-ink">
      You&apos;re offline — your report can&apos;t be sent yet. If someone is in danger, call 112.
    </div>
  );
}
