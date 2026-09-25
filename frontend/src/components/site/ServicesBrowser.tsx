"use client";

import { useMemo, useState } from "react";
import type { Service, ServiceCategory } from "@/lib/types";
import { CATEGORY_LABELS } from "@/lib/utils";
import { ServiceCard } from "./ServiceCard";
import { Reveal } from "@/components/ui/Reveal";
import { cn } from "@/lib/utils";

export function ServicesBrowser({ services }: { services: Service[] }) {
  const categories = useMemo(() => {
    const present = new Set(services.map((s) => s.category));
    return (Object.keys(CATEGORY_LABELS) as ServiceCategory[]).filter((c) =>
      present.has(c)
    );
  }, [services]);

  const [active, setActive] = useState<ServiceCategory | "ALL">("ALL");

  const filtered = services.filter(
    (s) => s.is_active && (active === "ALL" || s.category === active)
  );

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <FilterPill active={active === "ALL"} onClick={() => setActive("ALL")}>
          All Styles
        </FilterPill>
        {categories.map((c) => (
          <FilterPill key={c} active={active === c} onClick={() => setActive(c)}>
            {CATEGORY_LABELS[c]}
          </FilterPill>
        ))}
      </div>

      {filtered.length > 0 ? (
        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((s, i) => (
            <Reveal key={s.id} delay={Math.min(i * 0.04, 0.3)}>
              <ServiceCard service={s} />
            </Reveal>
          ))}
        </div>
      ) : (
        <div className="mt-16 rounded-2xl border border-dashed border-border p-12 text-center text-muted">
          No services in this category yet.
        </div>
      )}
    </div>
  );
}

function FilterPill({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "rounded-full border px-5 py-2 text-xs font-semibold uppercase tracking-wide transition-colors",
        active
          ? "border-ink bg-ink text-cream"
          : "border-border bg-card text-ink-soft hover:border-gold hover:text-gold"
      )}
    >
      {children}
    </button>
  );
}
