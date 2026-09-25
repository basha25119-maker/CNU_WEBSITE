import type { Barber } from "@/lib/types";
import { fullName } from "@/lib/utils";
import { imageUrl } from "@/lib/api";
import { PlaceholderArt } from "./PlaceholderArt";
import Link from "next/link";

export function BarberCard({ barber }: { barber: Barber }) {
  return (
    <div className="group overflow-hidden rounded-2xl border border-border bg-card transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_24px_48px_-24px_rgba(28,25,23,0.35)]">
      <div className="relative aspect-[4/5] w-full overflow-hidden">
        {barber.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={imageUrl(barber.image_url, "")}
            alt={fullName(barber.first_name, barber.last_name)}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <PlaceholderArt seed={`barber-${barber.id}`} icon="scissors" className="h-full w-full" />
        )}
      </div>
      <div className="p-5">
        <h3 className="font-display text-lg text-ink">
          {fullName(barber.first_name, barber.last_name)}
        </h3>
        {barber.bio && (
          <p className="mt-2 line-clamp-3 text-sm text-muted">{barber.bio}</p>
        )}
        <Link
          href={`/book?barber=${barber.id}`}
          className="mt-4 inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-gold"
        >
          Book with {barber.first_name} &rarr;
        </Link>
      </div>
    </div>
  );
}
