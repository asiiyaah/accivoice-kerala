/** Small stroke icon set — consistent weight, inherits currentColor. */
const PATHS = {
  mic: (
    <>
      <rect x="9" y="2.5" width="6" height="12" rx="3" />
      <path d="M5 10.5a7 7 0 0 0 14 0M12 17.5v4" />
    </>
  ),
  pin: (
    <>
      <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z" />
      <circle cx="12" cy="9.5" r="2.5" />
    </>
  ),
  car: (
    <>
      <path d="M4 16v-3.5l2-5h12l2 5V16M4 16h16M4 16v2.5M20 16v2.5M4 12.5h16" />
      <circle cx="7.5" cy="14.3" r=".6" fill="currentColor" />
      <circle cx="16.5" cy="14.3" r=".6" fill="currentColor" />
    </>
  ),
  injury: (
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="4" />
      <path d="M12 8v8M8 12h8" />
    </>
  ),
  block: (
    <>
      <path d="M12 3 4.5 20h15L12 3Z" />
      <path d="M8.2 12.5h7.6M6.6 16.3h10.8" />
    </>
  ),
  police: (
    <>
      <path d="M12 3 4.5 6v5.5c0 4.5 3.2 8 7.5 9.5 4.3-1.5 7.5-5 7.5-9.5V6L12 3Z" />
      <path d="m12 8.5 1.1 2.3 2.4.3-1.8 1.7.5 2.4L12 14l-2.2 1.2.5-2.4-1.8-1.7 2.4-.3L12 8.5Z" />
    </>
  ),
  ambulance: (
    <>
      <path d="M2.5 16.5V7.5h11v9M13.5 10.5h4l3 3.5v2.5h-2" />
      <path d="M8 9.5v4M6 11.5h4" />
      <circle cx="6.5" cy="17" r="1.8" />
      <circle cx="16.5" cy="17" r="1.8" />
      <path d="M8.3 17h6.4" />
    </>
  ),
  hospital: (
    <>
      <path d="M4 21V7l8-4 8 4v14M2.5 21h19" />
      <path d="M12 9v6M9 12h6" />
    </>
  ),
  traffic: (
    <>
      <rect x="7.5" y="2.5" width="9" height="19" rx="2.5" />
      <circle cx="12" cy="7" r="1.5" />
      <circle cx="12" cy="12" r="1.5" />
      <circle cx="12" cy="17" r="1.5" />
    </>
  ),
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  edit: (
    <>
      <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z" />
      <path d="m13.5 6.5 4 4" />
    </>
  ),
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  back: <path d="M19 12H5M11 6l-6 6 6 6" />,
  phone: (
    <path d="M5 4h3.5l1.5 4.5-2 1.5a11 11 0 0 0 6 6l1.5-2L20 15.5V19a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z" />
  ),
  quote: <path d="M5 18v-5a5 5 0 0 1 5-5M14 18v-5a5 5 0 0 1 5-5" />,
  console: (
    <>
      <rect x="4" y="4" width="7" height="7" rx="1.5" />
      <rect x="13" y="4" width="7" height="7" rx="1.5" />
      <rect x="4" y="13" width="7" height="7" rx="1.5" />
      <rect x="13" y="13" width="7" height="7" rx="1.5" />
    </>
  ),
} as const;

export type IconName = keyof typeof PATHS;

export default function Icon({
  name,
  className = "h-5 w-5",
  strokeWidth = 1.9,
}: {
  name: IconName;
  className?: string;
  strokeWidth?: number;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      {PATHS[name]}
    </svg>
  );
}
