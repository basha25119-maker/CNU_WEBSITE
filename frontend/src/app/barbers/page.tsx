import { api } from "@/lib/api";
import { Container, Eyebrow } from "@/components/ui/Container";
import { PageHero } from "@/components/site/PageHero";
import { BarberCard } from "@/components/site/BarberCard";
import { Reveal } from "@/components/ui/Reveal";
import type { Barber, Branch } from "@/lib/types";

export const metadata = { title: "Our Barbers" };

export default async function BarbersPage() {
  const [branchesRes, barbersRes] = await Promise.allSettled([
    api.branches(),
    api.barbers(),
  ]);

  const branches: Branch[] =
    branchesRes.status === "fulfilled" ? branchesRes.value : [];
  const barbers: Barber[] =
    barbersRes.status === "fulfilled" ? barbersRes.value : [];

  return (
    <>
      <PageHero
        eyebrow="The Team"
        title="Barbers behind the chair."
        description="Every barber listed here is real — bios and specialities only, never a photo of their face. Pick one during booking, or let us match you automatically."
      />

      <section className="py-20">
        <Container>
          {branches.length === 0 && barbers.length === 0 && (
            <p className="text-center text-muted">
              Barber profiles will appear here once the API is reachable.
            </p>
          )}

          {branches.map((branch) => {
            const branchBarbers = barbers.filter(
              (b) => b.branch_id === branch.id && b.is_active
            );
            if (branchBarbers.length === 0) return null;
            return (
              <div key={branch.id} className="mb-20 last:mb-0">
                <Reveal>
                  <Eyebrow>{branch.name}</Eyebrow>
                </Reveal>
                <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                  {branchBarbers.map((b, i) => (
                    <Reveal key={b.id} delay={0.05 * i}>
                      <BarberCard barber={b} />
                    </Reveal>
                  ))}
                </div>
              </div>
            );
          })}
        </Container>
      </section>
    </>
  );
}
