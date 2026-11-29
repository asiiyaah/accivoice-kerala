"use client";

import { DISTRICTS } from "@/lib/districts";

/** District dropdown. `allLabel` adds an "all/none" option with an empty value. */
export default function DistrictSelect({
  value,
  onChange,
  allLabel,
  disabled,
  label = "District",
  className = "",
}: {
  value: string;
  onChange: (code: string) => void;
  allLabel?: string;
  disabled?: boolean;
  label?: string;
  className?: string;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
      aria-label={label}
      className={`rounded-xl border border-night-line bg-night-2 px-3 py-2.5 text-sm outline-none focus:border-white/60 disabled:opacity-60 ${className}`}
    >
      {allLabel !== undefined && <option value="">{allLabel}</option>}
      {DISTRICTS.map((d) => (
        <option key={d.code} value={d.code}>
          {d.name}
        </option>
      ))}
    </select>
  );
}
