import { Container, Eyebrow } from "@/components/ui/Container";
import { BookingWizard } from "@/components/booking/BookingWizard";

export const metadata = { title: "Book an Appointment" };

function parseId(value: string | string[] | undefined): number | undefined {
  if (typeof value !== "string") return undefined;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

export default async function BookPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;

  return (
    <section className="py-20">
      <Container>
        <Eyebrow>Book an appointment</Eyebrow>
        <h1 className="mt-4 font-display text-4xl text-ink md:text-5xl">
          Reserve your chair
        </h1>
        <p className="mt-4 max-w-xl text-ink-soft">
          Five quick steps — no account, no payment. Your confirmation and
          booking reference arrive at the end.
        </p>

        <div className="mt-14 rounded-3xl border border-border bg-card p-6 md:p-10">
          <BookingWizard
            initialBranchId={parseId(sp.branch)}
            initialServiceId={parseId(sp.service)}
            initialBarberId={parseId(sp.barber)}
          />
        </div>
      </Container>
    </section>
  );
}
