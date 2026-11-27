import Link from "next/link";
import Image from "next/image";
import { api } from "@/lib/api";
import { Container, Eyebrow } from "@/components/ui/Container";
import { LinkButton } from "@/components/ui/Button";
import { Reveal } from "@/components/ui/Reveal";
import { ServiceCard } from "@/components/site/ServiceCard";
import { BarberCard } from "@/components/site/BarberCard";
import { BranchMap } from "@/components/site/BranchMap";
import { googleDirectionsUrl } from "@/lib/utils";
import type { Barber, Branch, Service } from "@/lib/types";

const MARQUEE_ITEMS = [
  "Precision Fades",
  "Beard Sculpting",
  "Hot Towel Shave",
  "Kids Cuts",
  "Colour & Grey Blending",
  "Facial Treatments",
  "Senior Grooming",
  "Outdoor Events",
];

export default async function HomePage() {
  const [branches, services, barbers] = await Promise.allSettled([
    api.branches(),
    api.services(),
    api.barbers(),
  ]);

  const branchList: Branch[] =
    branches.status === "fulfilled" ? branches.value : [];
  const serviceList: Service[] =
    services.status === "fulfilled" ? services.value : [];
  const barberList: Barber[] = barbers.status === "fulfilled" ? barbers.value : [];

  const featuredServices = serviceList
    .filter((s) => s.is_active)
    .slice(0, 6);
  const featuredBarbers = barberList.filter((b) => b.is_active).slice(0, 4);

  return (
    <>
      {/* HERO */}
      <section className="relative flex min-h-[92vh] items-center overflow-hidden bg-ink text-cream">
        <video
          autoPlay
          muted
          loop
          playsInline
          className="absolute inset-0 h-full w-full object-cover"
          style={{ filter: "brightness(0.55) contrast(1.15) saturate(0.85)" }}
        >
          <source src="/video/hero-bg.mp4" type="video/mp4" />
        </video>
        <div className="absolute inset-0 bg-gradient-to-r from-ink via-ink/70 to-ink/20" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink via-transparent to-ink/50" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(161,98,7,0.3),transparent_45%),radial-gradient(circle_at_80%_70%,rgba(161,98,7,0.15),transparent_50%)]" />

        <Container className="relative z-10 py-32">
          <div className="max-w-2xl">
            <Reveal>
              <span className="relative mb-6 inline-flex h-20 w-20 items-center justify-center rounded-full ring-2 ring-gold ring-offset-4 ring-offset-ink shadow-[0_0_35px_rgba(161,98,7,0.65)] sm:h-24 sm:w-24">
                <Image
                  src="/logo.jpg"
                  alt="CNU Barbers"
                  fill
                  sizes="96px"
                  className="rounded-full object-cover"
                  priority
                />
              </span>
            </Reveal>
            <Reveal>
              <Eyebrow>CNU Barbers &middot; Ilford &amp; Barking</Eyebrow>
            </Reveal>
            <Reveal delay={0.08}>
              <h1 className="mt-6 font-display text-5xl leading-[1.05] tracking-tight text-shadow-soft sm:text-6xl md:text-7xl">
                Sharp cuts,
                <br />
                <span className="text-gold">signature</span> standard.
              </h1>
            </Reveal>
            <Reveal delay={0.16}>
              <p className="mt-8 text-lg text-cream/80 text-shadow-soft">
                Two chairs. One uncompromising standard. Book precision fades,
                beard sculpting and classic grooming across our Ilford and
                Barking branches in under a minute, no account required.
              </p>
            </Reveal>
            <Reveal delay={0.24} className="mt-10 flex flex-wrap gap-4">
              <LinkButton href="/book" variant="secondary" size="lg">
                Book an appointment
              </LinkButton>
              <LinkButton href="/styles" variant="outline-light" size="lg">
                View styles &amp; pricing
              </LinkButton>
            </Reveal>

            <Reveal delay={0.32} className="mt-14 grid grid-cols-3 gap-8 border-t border-cream/15 pt-8">
              <Stat value={`${branchList.length || 2}`} label="Branches" />
              <Stat value={`${barberList.length || 8}+`} label="Master Barbers" />
              <Stat value="Mon–Sun" label="Open Weekly" />
            </Reveal>
          </div>
        </Container>
      </section>

      {/* MARQUEE */}
      <div className="overflow-hidden border-y border-border bg-cream-deep/80 py-4">
        <div className="flex w-max animate-marquee gap-10 whitespace-nowrap">
          {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, i) => (
            <span
              key={i}
              className="flex items-center gap-10 font-display text-sm uppercase tracking-[0.2em] text-ink-soft"
            >
              {item}
              <span className="text-gold">&#10022;</span>
            </span>
          ))}
        </div>
      </div>

      {/* ABOUT */}
      <section className="py-28">
        <Container className="grid items-center gap-16 md:grid-cols-2">
          <Reveal className="relative aspect-[4/5] overflow-hidden rounded-3xl bg-ink">
            <div
              className="absolute inset-0 bg-cover bg-center"
              style={{
                backgroundImage: "url('/about-bg.jpg')",
                filter: "brightness(0.75) contrast(1.1) saturate(0.9)",
              }}
            />
            {/* <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/10 to-transparent" />
            <div className="absolute inset-0 bg-noise" />
            <div className="absolute bottom-8 left-8 right-8 rounded-2xl bg-cream/95 p-6 backdrop-blur">
              <p className="font-display text-2xl text-ink">15+ years</p>
              <p className="text-sm text-muted">of combined chair experience across both branches</p>
            </div> */}
          </Reveal>

          <div>
            <Reveal><Eyebrow>Our Craft</Eyebrow></Reveal>
            <Reveal delay={0.08}>
              <h2 className="mt-4 font-display text-4xl leading-tight text-ink md:text-5xl">
                Barbering, treated as a craft — not a queue.
              </h2>
            </Reveal>
            <Reveal delay={0.16}>
              <p className="mt-6 text-ink-soft">
                Every appointment at CNU Barbers is built around precision:
                consultation first, sharp technical execution second, and a
                finish that holds. Choose your branch, your style, and — if
                you like — your barber. No preference works just as well;
                we&apos;ll match you with whoever&apos;s free and right for the job.
              </p>
            </Reveal>
            <Reveal delay={0.24} className="mt-8 flex flex-wrap gap-4">
              <LinkButton href="/barbers" variant="ghost" size="md" className="border border-ink/15">
                Meet the barbers
              </LinkButton>
              <LinkButton href="/branches" variant="ghost" size="md" className="border border-ink/15">
                Find a branch
              </LinkButton>
            </Reveal>
          </div>
        </Container>
      </section>

      {/* SERVICES */}
      <section className="bg-cream-deep/80 py-28">
        <Container>
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <Reveal><Eyebrow>Signature Styles</Eyebrow></Reveal>
              <Reveal delay={0.08}>
                <h2 className="mt-4 font-display text-4xl text-ink md:text-5xl">
                  Popular services
                </h2>
              </Reveal>
            </div>
            <Reveal delay={0.12}>
              <LinkButton href="/styles" variant="ghost" size="md" className="border border-ink/15">
                View full menu
              </LinkButton>
            </Reveal>
          </div>

          {featuredServices.length > 0 ? (
            <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {featuredServices.map((s, i) => (
                <Reveal key={s.id} delay={0.05 * i}>
                  <ServiceCard service={s} />
                </Reveal>
              ))}
            </div>
          ) : (
            <EmptyNotice message="Services will appear here as soon as the backend is reachable." />
          )}
        </Container>
      </section>

      {/* BRANCHES + MAP */}
      <section className="py-28">
        <Container>
          <Reveal><Eyebrow>Find Us</Eyebrow></Reveal>
          <Reveal delay={0.08}>
            <h2 className="mt-4 font-display text-4xl text-ink md:text-5xl">
              Two branches, one standard.
            </h2>
          </Reveal>

          <div className="mt-14 grid gap-8 lg:grid-cols-5">
            <Reveal delay={0.1} className="overflow-hidden rounded-3xl border border-border lg:col-span-3">
              <div className="h-[420px] w-full">
                <BranchMap branches={branchList} />
              </div>
            </Reveal>

            <div className="flex flex-col gap-6 lg:col-span-2">
              {branchList.length > 0 ? (
                branchList.map((b, i) => (
                  <Reveal key={b.id} delay={0.12 + i * 0.06}>
                    <div className="rounded-2xl border border-border bg-card p-6">
                      <h3 className="font-display text-xl text-ink">{b.name}</h3>
                      <p className="mt-2 text-sm text-ink-soft">
                        {b.address_line1}
                        {b.address_line2 ? `, ${b.address_line2}` : ""}
                        <br />
                        {b.city}, {b.postcode}
                      </p>
                      {b.phone && (
                        <p className="mt-2 text-sm text-muted">{b.phone}</p>
                      )}
                      {b.latitude != null && b.longitude != null && (
                        <a
                          href={googleDirectionsUrl(b.latitude, b.longitude)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-4 inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-gold"
                        >
                          Get directions &rarr;
                        </a>
                      )}
                    </div>
                  </Reveal>
                ))
              ) : (
                <EmptyNotice message="Branch details will appear here once the API is reachable." />
              )}
            </div>
          </div>
        </Container>
      </section>

      {/* BARBERS */}
      {featuredBarbers.length > 0 && (
        <section className="bg-cream-deep/80 py-28">
          <Container>
            <div className="flex flex-wrap items-end justify-between gap-6">
              <div>
                <Reveal><Eyebrow>The Team</Eyebrow></Reveal>
                <Reveal delay={0.08}>
                  <h2 className="mt-4 font-display text-4xl text-ink md:text-5xl">
                    Meet a few of our barbers
                  </h2>
                </Reveal>
              </div>
              <Reveal delay={0.12}>
                <LinkButton href="/barbers" variant="ghost" size="md" className="border border-ink/15">
                  View everyone
                </LinkButton>
              </Reveal>
            </div>

            <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {featuredBarbers.map((b, i) => (
                <Reveal key={b.id} delay={0.05 * i}>
                  <BarberCard barber={b} />
                </Reveal>
              ))}
            </div>
          </Container>
        </section>
      )}

      {/* FINAL CTA */}
      <section className="relative overflow-hidden bg-ink py-28 text-cream">
        <div
          className="absolute inset-0 bg-cover bg-center opacity-55"
          style={{
            backgroundImage: "url('/cta-bg.jpg')",
            filter: "brightness(0.6) saturate(0.9)",
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/80 to-ink/60" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(161,98,7,0.25),transparent_60%)]" />
        <div className="absolute inset-0 bg-noise" />
        <Container className="relative z-10 text-center">
          <Reveal>
            <h2 className="font-display text-4xl md:text-5xl">
              Ready for your next cut?
            </h2>
          </Reveal>
          <Reveal delay={0.1}>
            <p className="mx-auto mt-4 max-w-lg text-cream/70">
              Pick a branch, a style, and a time that suits you — with or
              without a barber preference.
            </p>
          </Reveal>
          <Reveal delay={0.2} className="mt-10 flex flex-wrap justify-center gap-4">
            <LinkButton href="/book" variant="secondary" size="lg">
              Book now
            </LinkButton>
            <Link
              href="/contact"
              className="inline-flex items-center text-sm uppercase tracking-wide text-cream/70 hover:text-gold"
            >
              Or get in touch &rarr;
            </Link>
          </Reveal>
        </Container>
      </section>
    </>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <p className="font-display text-3xl text-gold">{value}</p>
      <p className="mt-1 text-xs uppercase tracking-wide text-cream/50">{label}</p>
    </div>
  );
}

function EmptyNotice({ message }: { message: string }) {
  return (
    <div className="mt-10 rounded-2xl border border-dashed border-border bg-card p-10 text-center text-sm text-muted">
      {message}
    </div>
  );
}
