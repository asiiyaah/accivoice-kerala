import Link from "next/link";

export default function BackLink({ href, label = "Back" }: { href: string; label?: string }) {
  return (
    <Link
      href={href}
      className="inline-flex w-fit items-center gap-1 rounded-lg py-2 pr-3 text-sm font-semibold text-slate-600"
    >
      <span aria-hidden>←</span> {label}
    </Link>
  );
}
