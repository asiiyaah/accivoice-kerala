import Link from "next/link";

// Placeholder: the responder dashboard (incident list) is owned by the response team.
// Witnesses use /incidents/[id] to track their own report.
export default function IncidentsPage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <h1 className="text-2xl font-bold">Response dashboard</h1>
      <p className="text-ink-2">Coming soon.</p>
      <Link href="/" className="font-semibold text-signal underline">
        Back to home
      </Link>
    </main>
  );
}
