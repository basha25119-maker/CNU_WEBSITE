import { api } from "@/lib/api";
import { Container, Eyebrow } from "@/components/ui/Container";
import { PageHero } from "@/components/site/PageHero";
import { BranchMap } from "@/components/site/BranchMap";
import { LinkButton } from "@/components/ui/Button";
import type { Branch } from "@/lib/types";

export const metadata = { title: "Contact" };

const INSTAGRAM_URL =
  process.env.NEXT_PUBLIC_INSTAGRAM_URL ?? "https://instagram.com";

export default async function ContactPage() {
  let branches: Branch[] = [];
  try {
    branches = await api.branches();
  } catch {
    branches = [];
  }

  return (
    <>
      <PageHero
        eyebrow="Get in touch"
        title="Questions before you book?"
        description="Call your nearest branch directly, or follow along on Instagram for fresh cuts and availability updates."
      />

      <section className="py-20">
        <Container className="grid gap-10 lg:grid-cols-5">
          <div className="flex flex-col gap-6 lg:col-span-2">
            {branches.map((b) => (
              <div key={b.id} className="rounded-2xl border border-border bg-card p-7">
                <Eyebrow>{b.name}</Eyebrow>
                <p className="mt-3 text-sm leading-relaxed text-ink-soft">
                  {b.address_line1}
                  {b.address_line2 ? `, ${b.address_line2}` : ""}
                  <br />
                  {b.city}, {b.postcode}
                </p>
                {b.phone && (
                  <a
                    href={`tel:${b.phone.replace(/\s+/g, "")}`}
                    className="mt-3 inline-block font-display text-lg text-gold"
                  >
                    {b.phone}
                  </a>
                )}
              </div>
            ))}

            <div className="rounded-2xl border border-border bg-ink p-7 text-cream">
              <Eyebrow>Instagram</Eyebrow>
              <p className="mt-3 text-sm text-cream/70">
                Fresh cuts, walk-in availability and behind-the-chair moments
                — daily.
              </p>
              <a
                href={INSTAGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-flex items-center gap-2 font-display text-lg text-gold"
              >
                @cnubarbers &rarr;
              </a>
            </div>

            <LinkButton href="/book" size="md">
              Book an appointment
            </LinkButton>
          </div>

          <div className="overflow-hidden rounded-3xl border border-border lg:col-span-3">
            <div className="h-[420px] w-full lg:h-full lg:min-h-[520px]">
              <BranchMap branches={branches} />
            </div>
          </div>
        </Container>
      </section>
    </>
  );
}
