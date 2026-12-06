"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Icon, { type IconName } from "@/components/Icon";

const sections: { label: string; href: string; icon: IconName; available: boolean }[] = [
  { label: "Overview", href: "/hospital", icon: "console", available: true },
  { label: "Capacity", href: "/hospital/capacity", icon: "hospital", available: false },
  { label: "Ambulances", href: "/hospital/ambulances", icon: "ambulance", available: false },
  { label: "Drivers", href: "/hospital/drivers", icon: "police", available: false },
  { label: "History", href: "/hospital/history", icon: "check", available: false },
];

export default function HospitalWorkspaceNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Hospital workspace" className="border-t border-night-line/80">
      <ul className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 py-2 md:px-8">
        {sections.map((section) => {
          const active = section.available && pathname === section.href;
          const classes = `inline-flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold transition ${
            active ? "bg-go/15 text-emerald-300" : section.available ? "text-white/65 hover:bg-white/5 hover:text-white" : "cursor-not-allowed text-white/30"
          }`;
          return (
            <li key={section.label}>
              {section.available ? (
                <Link href={section.href} aria-current={active ? "page" : undefined} className={classes}>
                  <Icon name={section.icon} className="h-4 w-4" />
                  {section.label}
                </Link>
              ) : (
                <span aria-disabled="true" title="Available after the shared hospital operations APIs are integrated" className={classes}>
                  <Icon name={section.icon} className="h-4 w-4" />
                  {section.label}
                  <span className="sr-only">Unavailable until backend integration</span>
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
