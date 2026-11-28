import OfflineBanner from "@/components/OfflineBanner";

/** Mobile-first column for the witness experience. */
export default function CitizenLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grain min-h-dvh bg-paper text-ink">
      <OfflineBanner />
      <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pb-6 pt-4">{children}</div>
    </div>
  );
}
