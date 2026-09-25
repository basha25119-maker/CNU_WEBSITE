import { api } from "@/lib/api";
import { Container } from "@/components/ui/Container";
import { PageHero } from "@/components/site/PageHero";
import { ServicesBrowser } from "@/components/site/ServicesBrowser";
import type { Service } from "@/lib/types";

export const metadata = { title: "Styles & Services" };

export default async function StylesPage() {
  let services: Service[] = [];
  try {
    services = await api.services();
  } catch {
    services = [];
  }

  return (
    <>
      <PageHero
        eyebrow="Styles & Pricing"
        title="Every style, one menu."
        description="From precision fades to hot towel shaves — browse the full CNU Barbers menu, filtered by category. Prices marked 'Ask in shop' are quoted on consultation."
      />
      <section className="py-20">
        <Container>
          <ServicesBrowser services={services} />
        </Container>
      </section>
    </>
  );
}
