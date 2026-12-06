import Icon, { type IconName } from "@/components/Icon";

export default function HospitalIntegrationNotice({
  title,
  description,
  icon = "hospital",
}: {
  title: string;
  description: string;
  icon?: IconName;
}) {
  return (
    <div role="status" className="rounded-2xl border border-hazard/25 bg-hazard/[0.06] p-5 sm:p-6">
      <div className="flex items-start gap-4">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-hazard/10 text-hazard">
          <Icon name={icon} className="h-5 w-5" />
        </span>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-hazard">Integration pending</p>
          <h2 className="mt-1 font-display text-lg font-bold text-white">{title}</h2>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-white/55">{description}</p>
        </div>
      </div>
    </div>
  );
}
