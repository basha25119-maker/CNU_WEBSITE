import { Container, Eyebrow } from "@/components/ui/Container";

export function PageHero({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description?: string;
}) {
  return (
    <section className="relative overflow-hidden bg-ink py-24 text-cream">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_15%_10%,rgba(161,98,7,0.3),transparent_45%)]" />
      <div className="absolute inset-0 bg-noise" />
      <Container className="relative z-10">
        <Eyebrow>{eyebrow}</Eyebrow>
        <h1 className="mt-4 font-display text-4xl leading-tight md:text-6xl">
          {title}
        </h1>
        {description && (
          <p className="mt-6 max-w-2xl text-cream/70">{description}</p>
        )}
      </Container>
    </section>
  );
}
