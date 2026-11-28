/** Decorative voice waveform; animates while `active`. */
const BARS = [0.35, 0.6, 0.9, 0.5, 1, 0.7, 0.4, 0.85, 0.55, 0.95, 0.45, 0.75, 0.3, 0.65, 0.9, 0.5, 0.8, 0.4, 0.6, 0.35];

export default function Waveform({ active }: { active: boolean }) {
  return (
    <div className="flex h-14 items-center justify-center gap-[5px]" aria-hidden>
      {BARS.map((h, i) => (
        <span
          key={i}
          className={`w-[4px] origin-center rounded-full transition-colors duration-300 ${
            active ? "animate-wave bg-signal" : "bg-night-line"
          }`}
          style={{
            height: `${Math.round(h * 100)}%`,
            animationDelay: `${(i % 7) * -0.13}s`,
            animationDuration: `${0.9 + (i % 4) * 0.18}s`,
            transform: active ? undefined : "scaleY(0.18)",
          }}
        />
      ))}
    </div>
  );
}
