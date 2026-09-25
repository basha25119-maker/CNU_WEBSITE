import type { Service } from "@/lib/types";
import { formatDuration, formatPrice, iconForCategory } from "@/lib/utils";
import { imageUrl } from "@/lib/api";
import { PlaceholderArt } from "./PlaceholderArt";
import Link from "next/link";

export function ServiceCard({ service }: { service: Service }) {
  return (
    <div className="group flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_24px_48px_-24px_rgba(28,25,23,0.35)]">
      <div className="relative h-44 w-full overflow-hidden">
        {service.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={imageUrl(service.image_url, "")}
            alt={service.name}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <PlaceholderArt
            seed={`service-${service.id}`}
            icon={iconForCategory(service.category)}
            className="h-full w-full"
          />
        )}
        <span className="absolute left-3 top-3 rounded-full bg-cream/90 px-3 py-1 text-[10px] font-semibold uppercase tracking-wide text-ink-soft backdrop-blur">
          {service.audience}
        </span>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <h3 className="font-display text-lg text-ink">{service.name}</h3>
        {service.description && (
          <p className="mt-2 line-clamp-2 flex-1 text-sm text-muted">
            {service.description}
          </p>
        )}
        <div className="mt-4 flex items-center justify-between border-t border-border pt-4">
          <div className="text-sm text-ink-soft">
            {formatDuration(service.duration_minutes)}
          </div>
          <div className="font-display text-base text-gold">
            {formatPrice(service.price, service.price_type)}
          </div>
        </div>
        <Link
          href={`/book?service=${service.id}`}
          className="mt-4 inline-flex items-center justify-center rounded-full border border-ink/15 py-2.5 text-xs font-semibold uppercase tracking-wide text-ink transition-colors hover:border-gold hover:bg-gold hover:text-white"
        >
          Book this
        </Link>
      </div>
    </div>
  );
}
