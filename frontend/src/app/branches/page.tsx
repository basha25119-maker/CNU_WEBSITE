import { api } from "@/lib/api";
import { Container, Eyebrow } from "@/components/ui/Container";
import { PageHero } from "@/components/site/PageHero";
import { BranchMap } from "@/components/site/BranchMap";
import { LinkButton } from "@/components/ui/Button";
import { Reveal } from "@/components/ui/Reveal";
import { googleDirectionsUrl } from "@/lib/utils";
import type { Branch } from "@/lib/types";

export const metadata = { title: "Branches" };

export default async function BranchesPage() {
  let branches: Branch[] = [];
  try {
    branches = await api.branches();
  } catch {
    branches = [];
  }

  return (
    <>
      <PageHero
        eyebrow="Find Us"
        title="Two branches, easy to reach."
        description="Tap a pin — or the directions link on any branch card — to get turn-by-turn directions from wherever you are, no app permissions required."
      />

      <section className="py-20">
        <Container className="grid gap-10 lg:grid-cols-5">
          <div className="overflow-hidden rounded-3xl border border-border lg:col-span-3">
            <div className="h-[520px] w-full">
              <BranchMap branches={branches} />
            </div>
          </div>

          <div className="flex flex-col gap-6 lg:col-span-2">
            {branches.length === 0 && (
              <p className="text-muted">
                Branch details will appear here once the API is reachable.
              </p>
            )}
            {branches.map((b, i) => (
              <Reveal key={b.id} delay={i * 0.08}>
                <div className="rounded-2xl border border-border bg-card p-7">
                  <Eyebrow>{b.is_active ? "Open now" : "Currently closed"}</Eyebrow>
                  <h2 className="mt-3 font-display text-2xl text-ink">{b.name}</h2>
                  <p className="mt-3 text-sm leading-relaxed text-ink-soft">
                    {b.address_line1}
                    {b.address_line2 ? `, ${b.address_line2}` : ""}
                    <br />
                    {b.city}, {b.postcode}
                  </p>
                  {b.phone && (
                    <a
                      href={`tel:${b.phone.replace(/\s+/g, "")}`}
                      className="mt-2 inline-block text-sm text-muted hover:text-gold"
                    >
                      {b.phone}
                    </a>
                  )}

                  <div className="mt-6 flex flex-wrap gap-3">
                    <LinkButton href={`/book?branch=${b.id}`} size="sm">
                      Book here
                    </LinkButton>
                    {b.latitude != null && b.longitude != null && (
                      <a
                        href={googleDirectionsUrl(b.latitude, b.longitude)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center rounded-full border border-ink/15 px-6 py-3 text-xs font-semibold uppercase tracking-wide text-ink transition-colors hover:border-gold hover:text-gold"
                      >
                        Directions &rarr;
                      </a>
                    )}
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        </Container>
      </section>
    </>
  );
}
