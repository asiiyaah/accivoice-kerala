const TONE: Record<string, string> = {
  // waiting
  PENDING: "bg-amber-100 text-amber-800",
  REQUESTED: "bg-amber-100 text-amber-800",
  REPORTED: "bg-amber-100 text-amber-800",
  // moving
  DISPATCHED: "bg-blue-100 text-blue-800",
  EN_ROUTE: "bg-blue-100 text-blue-800",
  NOTIFIED: "bg-blue-100 text-blue-800",
  DIVERSION_INITIATED: "bg-blue-100 text-blue-800",
  IN_PROGRESS: "bg-blue-100 text-blue-800",
  // done
  ARRIVED: "bg-green-100 text-green-800",
  ACCEPTED: "bg-green-100 text-green-800",
  CLEARED: "bg-green-100 text-green-800",
  RESOLVED: "bg-green-100 text-green-800",
  // n/a
  NOT_REQUIRED: "bg-slate-100 text-slate-500",
};

export function statusLabel(status: string) {
  return status.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
}

export default function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-bold ${TONE[status] ?? "bg-slate-100 text-slate-700"}`}>
      {statusLabel(status)}
    </span>
  );
}
