import { cn } from "@/lib/utils";

const STEPS = ["Branch", "Style", "Barber", "Date & Time", "Your Details"];

export function ProgressBar({ current }: { current: number }) {
  return (
    <div className="flex items-center gap-2 overflow-x-auto pb-1">
      {STEPS.map((label, i) => (
        <div key={label} className="flex items-center gap-2">
          <div className="flex items-center gap-2 whitespace-nowrap">
            <span
              className={cn(
                "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold transition-colors",
                i < current && "bg-gold text-white",
                i === current && "bg-ink text-cream",
                i > current && "bg-cream-deep text-muted"
              )}
            >
              {i < current ? "✓" : i + 1}
            </span>
            <span
              className={cn(
                "text-xs font-medium uppercase tracking-wide",
                i === current ? "text-ink" : "text-muted"
              )}
            >
              {label}
            </span>
          </div>
          {i < STEPS.length - 1 && (
            <span className="h-px w-6 shrink-0 bg-border sm:w-10" />
          )}
        </div>
      ))}
    </div>
  );
}
