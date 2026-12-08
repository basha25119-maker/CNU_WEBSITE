"use client";

import { useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";
import type { AppointmentDetails } from "@/lib/types";
import { formatDuration, formatPrice } from "@/lib/utils";

const EMAIL_LABELS: Record<string, string> = {
  BOOKING_CONFIRMATION: "Confirmation to customer",
  BOOKING_ALERT: "New booking alert to shop",
  BOOKING_CANCELLED: "Cancellation to customer",
  BARBER_UNAVAILABLE: "Cancellation to customer",
};

export function BookingDetails({
  appointmentId,
  token,
  onClose,
}: {
  appointmentId: number;
  token: string;
  onClose: () => void;
}) {
  const [details, setDetails] = useState<AppointmentDetails | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .adminAppointmentDetails(token, appointmentId)
      .then(setDetails)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load this booking."));
  }, [token, appointmentId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const when = details && new Date(details.start_datetime);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/50 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Booking details"
        className="my-8 w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-wide text-muted">Booking</p>
            <h2 className="font-display text-2xl text-gold">{details?.booking_reference ?? "…"}</h2>
          </div>
          <button type="button" onClick={onClose} className="text-xs font-semibold uppercase tracking-wide text-muted">
            Close
          </button>
        </div>

        {error && <p className="mt-4 text-sm text-danger">{error}</p>}
        {!details && !error && <p className="mt-4 text-sm text-muted">Loading…</p>}

        {details && when && (
          <>
            <Section title="Customer">
              <Row label="Name" value={`${details.first_name} ${details.last_name}`} />
              <Row label="Phone" value={<a className="text-gold" href={`tel:${details.phone.replace(/\s+/g, "")}`}>{details.phone}</a>} />
              <Row label="Email" value={<a className="break-all text-gold" href={`mailto:${details.email}`}>{details.email}</a>} />
              <Row label="Notes" value={details.customer_notes || "None"} />
            </Section>

            <Section title="Appointment">
              <Row label="Status" value={details.status.replace("_", " ")} />
              <Row
                label="Date"
                value={when.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
              />
              <Row
                label="Time"
                value={`${details.start_datetime.slice(11, 16)} – ${details.end_datetime.slice(11, 16)} (${formatDuration(details.duration_minutes)})`}
              />
              <Row label="Service" value={details.service_name} />
              <Row label="Price" value={formatPrice(details.price, details.price_type)} />
              <Row label="Barber" value={details.barber_name} />
              <Row label="Branch" value={details.branch_name} />
              <Row label="Booked on" value={new Date(details.created_at).toLocaleDateString("en-GB")} />
            </Section>

            <Section title="Emails">
              {details.emails.length === 0 && <p className="text-sm text-muted">None</p>}
              {details.emails.map((m, i) => (
                <Row key={i} label={EMAIL_LABELS[m.type] ?? m.type} value={m.status} />
              ))}
            </Section>
          </>
        )}
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mt-5">
      <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-gold">{title}</h3>
      <dl className="mt-2">{children}</dl>
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-border py-2 text-sm">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right font-medium text-ink">{value}</dd>
    </div>
  );
}
