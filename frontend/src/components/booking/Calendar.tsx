"use client";

import { useState } from "react";
import { getMonthMatrix, isPastDay, toDateKey, cn } from "@/lib/utils";

const MONTH_NAMES = [
  "January","February","March","April","May","June",
  "July","August","September","October","November","December",
];
const DAY_LABELS = ["S", "M", "T", "W", "T", "F", "S"];

export function Calendar({
  selected,
  onSelect,
  maxMonthsAhead = 3,
}: {
  selected: string | null;
  onSelect: (dateKey: string) => void;
  maxMonthsAhead?: number;
}) {
  const today = new Date();
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());

  const weeks = getMonthMatrix(viewYear, viewMonth);

  const monthsFromToday =
    (viewYear - today.getFullYear()) * 12 + (viewMonth - today.getMonth());

  function shift(delta: number) {
    let m = viewMonth + delta;
    let y = viewYear;
    if (m < 0) { m = 11; y -= 1; }
    if (m > 11) { m = 0; y += 1; }
    setViewYear(y);
    setViewMonth(m);
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => shift(-1)}
          disabled={monthsFromToday <= 0}
          className="flex h-8 w-8 items-center justify-center rounded-full border border-border text-ink-soft transition-colors hover:border-gold hover:text-gold disabled:opacity-30"
          aria-label="Previous month"
        >
          &larr;
        </button>
        <p className="font-display text-lg text-ink">
          {MONTH_NAMES[viewMonth]} {viewYear}
        </p>
        <button
          type="button"
          onClick={() => shift(1)}
          disabled={monthsFromToday >= maxMonthsAhead}
          className="flex h-8 w-8 items-center justify-center rounded-full border border-border text-ink-soft transition-colors hover:border-gold hover:text-gold disabled:opacity-30"
          aria-label="Next month"
        >
          &rarr;
        </button>
      </div>

      <div className="mt-4 grid grid-cols-7 gap-1 text-center text-[11px] uppercase tracking-wide text-muted">
        {DAY_LABELS.map((d, i) => (
          <div key={i}>{d}</div>
        ))}
      </div>

      <div className="mt-1 grid grid-cols-7 gap-1">
        {weeks.flat().map((date, i) => {
          if (!date) return <div key={i} />;
          const key = toDateKey(date);
          const past = isPastDay(date);
          const isSelected = selected === key;
          return (
            <button
              type="button"
              key={i}
              disabled={past}
              onClick={() => onSelect(key)}
              className={cn(
                "aspect-square rounded-lg text-sm transition-colors",
                past && "cursor-not-allowed text-border",
                !past && !isSelected && "text-ink-soft hover:bg-cream-deep",
                isSelected && "bg-ink text-cream font-semibold"
              )}
            >
              {date.getDate()}
            </button>
          );
        })}
      </div>
    </div>
  );
}
