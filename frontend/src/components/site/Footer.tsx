import Link from "next/link";
import { api } from "@/lib/api";
import { Logo } from "./Logo";
import { Container } from "@/components/ui/Container";
import type { Branch } from "@/lib/types";

const INSTAGRAM_URL =
  process.env.NEXT_PUBLIC_INSTAGRAM_URL ?? "https://instagram.com";

function InstagramIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden>
      <rect x="3" y="3" width="18" height="18" rx="5" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="17.2" cy="6.8" r="1" fill="currentColor" />
    </svg>
  );
}

export async function Footer() {
  let branches: Branch[] = [];
  try {
    branches = await api.branches();
  } catch {
    branches = [];
  }

  return (
    <footer className="border-t border-ink/10 bg-ink text-cream/80">
      <Container className="grid gap-12 py-16 md:grid-cols-4">
        <div className="md:col-span-1">
          <Logo light />
          <p className="mt-6 max-w-xs text-sm leading-relaxed text-cream/60">
            Precision cuts, sharp fades, and old-school hospitality — two
            chairs, one standard.
          </p>
          <a
            href={INSTAGRAM_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-6 inline-flex items-center gap-2 text-sm uppercase tracking-wide text-cream/70 transition-colors hover:text-gold"
          >
            <InstagramIcon />
            Follow us
          </a>
        </div>

        <div>
          <h4 className="font-display text-sm uppercase tracking-[0.2em] text-gold">
            Explore
          </h4>
          <ul className="mt-5 space-y-3 text-sm">
            <li><Link href="/styles" className="hover:text-gold">Styles &amp; Services</Link></li>
            <li><Link href="/barbers" className="hover:text-gold">Our Barbers</Link></li>
            <li><Link href="/branches" className="hover:text-gold">Branches</Link></li>
            <li><Link href="/book" className="hover:text-gold">Book an Appointment</Link></li>
          </ul>
        </div>

        <div>
          <h4 className="font-display text-sm uppercase tracking-[0.2em] text-gold">
            Branches
          </h4>
          <ul className="mt-5 space-y-4 text-sm">
            {branches.length === 0 && (
              <li className="text-cream/50">Branches unavailable right now.</li>
            )}
            {branches.map((b) => (
              <li key={b.id}>
                <p className="text-cream/90">{b.name}</p>
                <p className="text-cream/50">
                  {b.address_line1}, {b.city} {b.postcode}
                </p>
                {b.phone && <p className="text-cream/50">{b.phone}</p>}
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h4 className="font-display text-sm uppercase tracking-[0.2em] text-gold">
            Contact
          </h4>
          <ul className="mt-5 space-y-3 text-sm">
            <li><Link href="/contact" className="hover:text-gold">Get in touch</Link></li>
            <li><Link href="/admin/login" className="text-cream/40 hover:text-gold">Admin</Link></li>
          </ul>
        </div>
      </Container>

      <div className="border-t border-cream/10 py-6">
        <Container className="flex flex-col items-center justify-between gap-2 text-xs text-cream/40 md:flex-row">
          <p>&copy; {new Date().getFullYear()} CNU Barbers. All rights reserved.</p>
          <p>Ilford &middot; Barking</p>
        </Container>
      </div>
    </footer>
  );
}
