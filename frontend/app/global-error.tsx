"use client";

/** Last-resort screen if the root layout itself fails (must render its own <html>). */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", background: "#f4efe6", color: "#17140f" }}>
        <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 24, textAlign: "center" }}>
          <div style={{ maxWidth: 420 }}>
            <h1 style={{ fontSize: 28, margin: "0 0 8px" }}>Something went wrong</h1>
            <p style={{ margin: "0 0 20px", color: "#5a5247" }}>
              AcciVoice couldn&apos;t start. Try again. If someone is in danger, call 112 now.
            </p>
            <button
              type="button"
              onClick={reset}
              style={{ padding: "12px 20px", borderRadius: 12, border: 0, background: "#17140f", color: "#fff", fontWeight: 700 }}
            >
              Try again
            </button>
            <p style={{ marginTop: 24 }}>
              <a href="tel:112" style={{ color: "#e2321f", fontWeight: 700, fontSize: 20 }}>
                Call 112
              </a>
            </p>
          </div>
        </main>
      </body>
    </html>
  );
}
