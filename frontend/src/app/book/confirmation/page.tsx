import Link from "next/link";
import { api } from "@/lib/api";
import { Container } from "@/components/ui/Container";
import { LinkButton } from "@/components/ui/Button";
import { fullName } from "@/lib/utils";

export const metadata = { title: "Booking Confirmed" };

export default async function ConfirmationPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const ref = typeof sp.ref === "string" ? sp.ref : null;

  if (!ref) {
    return <NotFoundState />;
  }

  try {
    const appointment = await api.appointmentByReference(ref);
    const [branch, service, barber] = await Promise.allSettled([
      api.branch(appointment.branch_id),
      Promise.all(appointment.service_ids.map((id) => api.service(id))),
      api.barber(appointment.barber_id),
    ]);

    const start = new Date(appointment.start_datetime);

    return (
      <section className="py-24">
        <Container className="mx-auto max-w-2xl text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-gold/10 text-3xl text-gold">
            ✓
          </div>
          <h1 className="mt-6 font-display text-4xl text-ink md:text-5xl">
            You&apos;re booked in.
          </h1>
          <p className="mt-4 text-ink-soft">
            A confirmation has been sent — keep your reference below handy.
          </p>

          <div className="mt-10 rounded-3xl border border-border bg-card p-8 text-left">
            <p className="text-center font-display text-3xl tracking-wide text-gold">
              {appointment.booking_reference}
            </p>
            <dl className="mt-8 space-y-4 text-sm">
              <Row
                label="Branch"
                value={branch.status === "fulfilled" ? branch.value.name : "—"}
              />
              <Row
                label="Services"
                value={service.status === "fulfilled" ? service.value.map((s) => s.name).join(", ") : "—"}
              />
              <Row
                label="Barber"
                value={
                  barber.status === "fulfilled"
                    ? fullName(barber.value.first_name, barber.value.last_name)
                    : "—"
                }
              />
              <Row
                label="Date & time"
                value={start.toLocaleString("en-GB", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              />
              <Row label="Status" value={appointment.status} />
            </dl>
          </div>

          <p className="mt-6 text-xs text-muted">
            Look up this booking anytime using its reference number.
          </p>

          <div className="mt-10 flex flex-wrap justify-center gap-4">
            <LinkButton href="/" variant="ghost" size="md" className="border border-ink/15">
              Back to home
            </LinkButton>
            <LinkButton href="/book" size="md">
              Book another
            </LinkButton>
          </div>
        </Container>
      </section>
    );
  } catch {
    return <NotFoundState />;
  }
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between border-b border-border pb-3">
      <dt className="text-muted">{label}</dt>
      <dd className="font-medium text-ink">{value}</dd>
    </div>
  );
}

function NotFoundState() {
  return (
    <section className="py-32">
      <Container className="mx-auto max-w-lg text-center">
        <h1 className="font-display text-3xl text-ink">Booking not found</h1>
        <p className="mt-4 text-muted">
          We couldn&apos;t find a booking with that reference. Double-check the
          link, or make a new appointment below.
        </p>
        <div className="mt-8 flex justify-center gap-4">
          <LinkButton href="/book">Book an appointment</LinkButton>
          <Link href="/" className="inline-flex items-center text-sm text-muted hover:text-gold">
            Home
          </Link>
        </div>
      </Container>
    </section>
  );
}
