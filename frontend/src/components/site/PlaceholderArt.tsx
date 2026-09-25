import { cn } from "@/lib/utils";

const PALETTES = [
  ["#1c1917", "#44403c"],
  ["#3f2d0f", "#a16207"],
  ["#2a2622", "#78716c"],
  ["#1c1917", "#78350f"],
];

function hashSeed(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return h;
}

/**
 * Deterministic, license-free art used wherever image_url is null —
 * a barber-pole stripe motif over a charcoal/gold gradient, never a
 * real photo (see the "no barber face photos" rule).
 */
export function PlaceholderArt({
  seed,
  icon = "scissors",
  className,
}: {
  seed: string;
  icon?: "scissors" | "razor" | "comb" | "pin" | "chair";
  className?: string;
}) {
  const idx = hashSeed(seed) % PALETTES.length;
  const [from, to] = PALETTES[idx];
  const angle = 25 + (hashSeed(seed + "a") % 40);

  return (
    <div
      className={cn("relative flex items-center justify-center overflow-hidden", className)}
      style={{ background: `linear-gradient(135deg, ${from}, ${to})` }}
    >
      <div
        className="absolute inset-0 opacity-25"
        style={{
          backgroundImage: `repeating-linear-gradient(${angle}deg, rgba(250,248,244,0.9) 0px, rgba(250,248,244,0.9) 10px, transparent 10px, transparent 26px)`,
        }}
      />
      <div className="absolute inset-0 bg-noise" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent" />
      <IconGlyph icon={icon} className="relative h-10 w-10 text-cream/70 md:h-14 md:w-14" />
    </div>
  );
}

function IconGlyph({ icon, className }: { icon: string; className?: string }) {
  const common = {
    className,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.4,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  switch (icon) {
    case "razor":
      return (
        <svg {...common}>
          <path d="M4 12h11l4-3-1-3-4 1-3 5" />
          <path d="M4 12l3 6h3l-2-6" />
        </svg>
      );
    case "comb":
      return (
        <svg {...common}>
          <path d="M4 4h16v4H4z" />
          {Array.from({ length: 7 }).map((_, i) => (
            <line key={i} x1={5 + i * 2.2} y1="8" x2={5 + i * 2.2} y2="20" />
          ))}
        </svg>
      );
    case "pin":
      return (
        <svg {...common}>
          <path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z" />
          <circle cx="12" cy="9.5" r="2.5" />
        </svg>
      );
    case "chair":
      return (
        <svg {...common}>
          <path d="M6 4v10a3 3 0 0 0 3 3h6a3 3 0 0 0 3-3V4" />
          <path d="M9 21v-4M15 21v-4M6 9h12" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <circle cx="6" cy="6" r="2.5" />
          <circle cx="6" cy="18" r="2.5" />
          <line x1="8" y1="7.5" x2="20" y2="16.5" />
          <line x1="8" y1="16.5" x2="20" y2="7.5" />
        </svg>
      );
  }
}
