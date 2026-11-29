import { LanguageProvider } from "@/lib/i18n";
import ActiveRole from "@/components/ActiveRole";
import CitizenAside from "@/components/CitizenAside";
import OfflineBanner from "@/components/OfflineBanner";

/**
 * Phone: a single full-height column.
 * Desktop: context panel on the left, the reporting flow as a card on the right.
 */
export default function CitizenLayout({ children }: { children: React.ReactNode }) {
  return (
    <LanguageProvider>
    <div className="grain min-h-dvh bg-paper text-ink">
      <ActiveRole role="reporter" />
      <OfflineBanner />
      <div className="lg:mx-auto lg:grid lg:max-w-6xl lg:grid-cols-[minmax(0,1fr)_28rem] lg:gap-14 lg:px-10 xl:gap-20">
        <CitizenAside />
        <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pb-6 pt-4 sm:px-6 lg:my-6 lg:min-h-[calc(100dvh-3rem)] lg:rounded-[28px] lg:border lg:border-line lg:bg-card/60 lg:px-7 lg:py-7 lg:shadow-[0_30px_60px_-40px_rgb(23_20_15/0.45)]">
          {children}
        </div>
      </div>
    </div>
    </LanguageProvider>
  );
}
