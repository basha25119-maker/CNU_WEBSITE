"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import type {
  AvailabilitySlot,
  Barber,
  Branch,
  Service,
} from "@/lib/types";
import {
  CATEGORY_LABELS,
  cn,
  formatDuration,
  formatFriendlyDate,
  formatPrice,
  formatSlotTime,
  fullName,
} from "@/lib/utils";
import { ProgressBar } from "./ProgressBar";
import { Calendar } from "./Calendar";
import { Button } from "@/components/ui/Button";

const ERROR_MESSAGES: Record<string, string> = {
  BOOKING_CONFLICT:
    "That time was just taken by someone else. Pick another slot below.",
  APPOINTMENT_IN_PAST: "That time has already passed — please choose another.",
  OUTSIDE_WORKING_HOURS: "That time falls outside working hours. Please choose another slot.",
  BARBER_TIME_OFF: "That barber isn't available then. Please choose another slot.",
  SERVICE_NOT_OFFERED: "That combination isn't available — please pick a different barber or style.",
  BARBER_BRANCH_MISMATCH: "That barber isn't at this branch — please start again.",
  BARBER_INACTIVE: "That barber is no longer available — please choose another.",
  BRANCH_INACTIVE: "This branch is currently unavailable.",
  SERVICE_INACTIVE: "That style is no longer available.",
};

function friendlyError(err: unknown): string {
  if (err instanceof ApiError) {
    return ERROR_MESSAGES[err.code] ?? err.message;
  }
  return "Something went wrong. Please try again.";
}

export function BookingWizard({
  initialBranchId,
  initialServiceId,
  initialBarberId,
}: {
  initialBranchId?: number;
  initialServiceId?: number;
  initialBarberId?: number;
}) {
  const router = useRouter();
  const [step, setStep] = useState(0);

  // Reference data
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loadingBranches, setLoadingBranches] = useState(true);
  const [services, setServices] = useState<Service[]>([]);
  const [loadingServices, setLoadingServices] = useState(true);
  const [barbers, setBarbers] = useState<Barber[]>([]);
  const [loadingBarbers, setLoadingBarbers] = useState(false);
  const [eligibleBarberIds, setEligibleBarberIds] = useState<Set<number> | null>(null);

  // Selections
  const [branchId, setBranchId] = useState<number | null>(initialBranchId ?? null);
  const [serviceId, setServiceId] = useState<number | null>(initialServiceId ?? null);
  const [barberChoice, setBarberChoice] = useState<"unset" | "none" | number>(
    initialBarberId ? initialBarberId : "unset"
  );
  const [date, setDate] = useState<string | null>(null);
  const [slot, setSlot] = useState<AvailabilitySlot | null>(null);
  const [slots, setSlots] = useState<AvailabilitySlot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [availabilityError, setAvailabilityError] = useState<string | null>(null);

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Initial loads
  useEffect(() => {
    api
      .branches()
      .then(setBranches)
      .catch(() => setBranches([]))
      .finally(() => setLoadingBranches(false));
    api
      .services()
      .then(setServices)
      .catch(() => setServices([]))
      .finally(() => setLoadingServices(false));
  }, []);

  // If arriving with a preselected barber, resolve their branch + eligible services.
  useEffect(() => {
    if (typeof barberChoice !== "number") return;
    api.barber(barberChoice).then((b) => {
      setBranchId((prev) => prev ?? b.branch_id);
    }).catch(() => {});
    api
      .barberServices(barberChoice)
      .then((list) => setEligibleBarberIds(new Set(list.map((s) => s.id))))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load barbers whenever the branch changes.
  useEffect(() => {
    if (branchId == null) return;
    setLoadingBarbers(true);
    api
      .barbers(branchId)
      .then(setBarbers)
      .catch(() => setBarbers([]))
      .finally(() => setLoadingBarbers(false));
  }, [branchId]);

  // Determine which barbers (at this branch) actually offer the selected service.
  const [barberServiceMap, setBarberServiceMap] = useState<Record<number, Set<number>>>({});
  useEffect(() => {
    if (barbers.length === 0) return;
    let cancelled = false;
    Promise.all(
      barbers.map((b) =>
        api
          .barberServices(b.id)
          .then((list) => [b.id, new Set(list.map((s) => s.id))] as const)
          .catch(() => [b.id, new Set<number>()] as const)
      )
    ).then((entries) => {
      if (cancelled) return;
      const map: Record<number, Set<number>> = {};
      entries.forEach(([id, set]) => (map[id] = set));
      setBarberServiceMap(map);
    });
    return () => {
      cancelled = true;
    };
  }, [barbers]);

  // Fetch availability whenever branch/service/barber/date change.
  useEffect(() => {
    if (!branchId || !serviceId || !date) return;
    setLoadingSlots(true);
    setAvailabilityError(null);
    setSlot(null);
    api
      .availability({
        branch_id: branchId,
        service_id: serviceId,
        date,
        barber_id: typeof barberChoice === "number" ? barberChoice : undefined,
      })
      .then((res) => setSlots(res.slots))
      .catch((err) => {
        setSlots([]);
        setAvailabilityError(friendlyError(err));
      })
      .finally(() => setLoadingSlots(false));
  }, [branchId, serviceId, barberChoice, date]);

  const selectedBranch = branches.find((b) => b.id === branchId) ?? null;
  const selectedService = services.find((s) => s.id === serviceId) ?? null;
  const selectedBarber =
    typeof barberChoice === "number"
      ? barbers.find((b) => b.id === barberChoice) ?? null
      : null;

  const visibleServices = useMemo(() => {
    if (eligibleBarberIds) {
      return services.filter((s) => s.is_active && eligibleBarberIds.has(s.id));
    }
    return services.filter((s) => s.is_active);
  }, [services, eligibleBarberIds]);

  const eligibleBarbers = useMemo(() => {
    if (!serviceId) return barbers;
    return barbers.filter((b) => {
      const set = barberServiceMap[b.id];
      return set ? set.has(serviceId) : true;
    });
  }, [barbers, barberServiceMap, serviceId]);

  function canProceed(): boolean {
    switch (step) {
      case 0:
        return branchId != null;
      case 1:
        return serviceId != null;
      case 2:
        return barberChoice !== "unset";
      case 3:
        return date != null && slot != null;
      case 4:
        return (
          firstName.trim().length > 0 &&
          lastName.trim().length > 0 &&
          /\S+@\S+\.\S+/.test(email) &&
          phone.trim().length >= 7
        );
      default:
        return false;
    }
  }

  async function handleSubmit() {
    if (!branchId || !serviceId || !date || !slot) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const appointment = await api.createAppointment({
        branch_id: branchId,
        barber_id: typeof barberChoice === "number" ? barberChoice : undefined,
        service_id: serviceId,
        start_datetime: `${date}T${slot.start}:00`,
        customer: {
          first_name: firstName.trim(),
          last_name: lastName.trim(),
          email: email.trim(),
          phone: phone.trim(),
        },
        customer_notes: notes.trim() || undefined,
      });
      router.push(`/book/confirmation?ref=${appointment.booking_reference}`);
    } catch (err) {
      setSubmitError(friendlyError(err));
      if (err instanceof ApiError && err.code === "BOOKING_CONFLICT" && date) {
        // Refresh availability so the stale slot disappears immediately.
        api
          .availability({
            branch_id: branchId,
            service_id: serviceId,
            date,
            barber_id: typeof barberChoice === "number" ? barberChoice : undefined,
          })
          .then((res) => setSlots(res.slots))
          .catch(() => {});
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <ProgressBar current={step} />

      <div className="mt-10 min-h-[420px]">
        {step === 0 && (
          <StepBranch
            branches={branches}
            loading={loadingBranches}
            selected={branchId}
            onSelect={(id) => {
              setBranchId(id);
              setBarberChoice("unset");
            }}
          />
        )}

        {step === 1 && (
          <StepService
            services={visibleServices}
            loading={loadingServices}
            selected={serviceId}
            onSelect={setServiceId}
          />
        )}

        {step === 2 && (
          <StepBarber
            barbers={eligibleBarbers}
            loading={loadingBarbers}
            selected={barberChoice}
            onSelect={setBarberChoice}
          />
        )}

        {step === 3 && (
          <StepDateTime
            date={date}
            onDateChange={setDate}
            slots={slots}
            loading={loadingSlots}
            error={availabilityError}
            selectedSlot={slot}
            onSelectSlot={setSlot}
          />
        )}

        {step === 4 && (
          <StepDetails
            firstName={firstName}
            lastName={lastName}
            email={email}
            phone={phone}
            notes={notes}
            setFirstName={setFirstName}
            setLastName={setLastName}
            setEmail={setEmail}
            setPhone={setPhone}
            setNotes={setNotes}
            summary={{
              branch: selectedBranch,
              service: selectedService,
              barber: selectedBarber,
              noPreference: barberChoice === "none",
              date,
              slot,
            }}
            submitError={submitError}
          />
        )}
      </div>

      <div className="mt-10 flex items-center justify-between border-t border-border pt-6">
        <Button
          type="button"
          variant="ghost"
          className="border border-ink/15"
          disabled={step === 0}
          onClick={() => setStep((s) => Math.max(0, s - 1))}
        >
          Back
        </Button>

        {step < 4 ? (
          <Button
            type="button"
            disabled={!canProceed()}
            onClick={() => setStep((s) => Math.min(4, s + 1))}
          >
            Continue
          </Button>
        ) : (
          <Button
            type="button"
            disabled={!canProceed() || submitting}
            onClick={handleSubmit}
          >
            {submitting ? "Booking…" : "Confirm booking"}
          </Button>
        )}
      </div>
    </div>
  );
}

// -----------------------------------------------------------------------
// Step 1 — Branch
// -----------------------------------------------------------------------
function StepBranch({
  branches,
  loading,
  selected,
  onSelect,
}: {
  branches: Branch[];
  loading: boolean;
  selected: number | null;
  onSelect: (id: number) => void;
}) {
  if (loading) return <StepSkeleton />;
  if (branches.length === 0)
    return <EmptyState message="No branches are available right now." />;

  return (
    <div>
      <StepHeading title="Choose your branch" />
      <div className="grid gap-4 sm:grid-cols-2">
        {branches.map((b) => (
          <button
            key={b.id}
            type="button"
            onClick={() => onSelect(b.id)}
            className={cn(
              "rounded-2xl border p-6 text-left transition-all",
              selected === b.id
                ? "border-ink bg-ink text-cream"
                : "border-border bg-card hover:border-gold"
            )}
          >
            <p className="font-display text-xl">{b.name}</p>
            <p
              className={cn(
                "mt-2 text-sm",
                selected === b.id ? "text-cream/70" : "text-muted"
              )}
            >
              {b.address_line1}, {b.city} {b.postcode}
            </p>
          </button>
        ))}
      </div>
    </div>
  );
}

// -----------------------------------------------------------------------
// Step 2 — Service
// -----------------------------------------------------------------------
function StepService({
  services,
  loading,
  selected,
  onSelect,
}: {
  services: Service[];
  loading: boolean;
  selected: number | null;
  onSelect: (id: number) => void;
}) {
  if (loading) return <StepSkeleton />;
  if (services.length === 0)
    return <EmptyState message="No styles are available for this selection yet." />;

  const grouped = services.reduce<Record<string, Service[]>>((acc, s) => {
    (acc[s.category] ??= []).push(s);
    return acc;
  }, {});

  return (
    <div>
      <StepHeading title="Pick your style" />
      <div className="space-y-10">
        {Object.entries(grouped).map(([category, list]) => (
          <div key={category}>
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-gold">
              {CATEGORY_LABELS[category as keyof typeof CATEGORY_LABELS] ?? category}
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {list.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onSelect(s.id)}
                  className={cn(
                    "flex items-start justify-between gap-3 rounded-xl border p-4 text-left transition-all",
                    selected === s.id
                      ? "border-ink bg-ink text-cream"
                      : "border-border bg-card hover:border-gold"
                  )}
                >
                  <div>
                    <p className="font-medium">{s.name}</p>
                    <p
                      className={cn(
                        "mt-1 text-xs",
                        selected === s.id ? "text-cream/60" : "text-muted"
                      )}
                    >
                      {formatDuration(s.duration_minutes)}
                    </p>
                  </div>
                  <p
                    className={cn(
                      "shrink-0 font-display text-sm",
                      selected === s.id ? "text-gold" : "text-gold"
                    )}
                  >
                    {formatPrice(s.price, s.price_type)}
                  </p>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// -----------------------------------------------------------------------
// Step 3 — Barber preference
// -----------------------------------------------------------------------
function StepBarber({
  barbers,
  loading,
  selected,
  onSelect,
}: {
  barbers: Barber[];
  loading: boolean;
  selected: "unset" | "none" | number;
  onSelect: (choice: "none" | number) => void;
}) {
  return (
    <div>
      <StepHeading
        title="Barber preference"
        subtitle="Entirely optional — most guests are happy with 'no preference'."
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <button
          type="button"
          onClick={() => onSelect("none")}
          className={cn(
            "flex flex-col items-center justify-center gap-3 rounded-2xl border p-8 text-center transition-all",
            selected === "none"
              ? "border-ink bg-ink text-cream"
              : "border-gold/50 bg-cream-deep hover:border-gold"
          )}
        >
          <span className="flex h-12 w-12 items-center justify-center rounded-full border border-current text-lg">
            ✓
          </span>
          <p className="font-display text-lg">No preference</p>
          <p className={cn("text-xs", selected === "none" ? "text-cream/60" : "text-muted")}>
            We&apos;ll match you with the first available qualified barber.
          </p>
        </button>

        {loading && <StepSkeleton small />}

        {!loading &&
          barbers.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => onSelect(b.id)}
              className={cn(
                "rounded-2xl border p-6 text-left transition-all",
                selected === b.id
                  ? "border-ink bg-ink text-cream"
                  : "border-border bg-card hover:border-gold"
              )}
            >
              <p className="font-display text-lg">
                {fullName(b.first_name, b.last_name)}
              </p>
              {b.bio && (
                <p
                  className={cn(
                    "mt-2 line-clamp-2 text-xs",
                    selected === b.id ? "text-cream/60" : "text-muted"
                  )}
                >
                  {b.bio}
                </p>
              )}
            </button>
          ))}
      </div>
    </div>
  );
}

// -----------------------------------------------------------------------
// Step 4 — Date & time
// -----------------------------------------------------------------------
function StepDateTime({
  date,
  onDateChange,
  slots,
  loading,
  error,
  selectedSlot,
  onSelectSlot,
}: {
  date: string | null;
  onDateChange: (d: string) => void;
  slots: AvailabilitySlot[];
  loading: boolean;
  error: string | null;
  selectedSlot: AvailabilitySlot | null;
  onSelectSlot: (s: AvailabilitySlot) => void;
}) {
  const available = slots.filter((s) => s.available);

  return (
    <div>
      <StepHeading title="Choose date & time" />
      <div className="grid gap-8 lg:grid-cols-[340px_1fr]">
        <Calendar selected={date} onSelect={onDateChange} />

        <div>
          {!date && (
            <EmptyState message="Pick a date on the calendar to see available times." />
          )}
          {date && loading && <StepSkeleton />}
          {date && !loading && error && <EmptyState message={error} />}
          {date && !loading && !error && (
            <>
              <p className="mb-4 font-display text-lg text-ink">
                {formatFriendlyDate(date)}
              </p>
              {available.length === 0 ? (
                <EmptyState message="Fully booked on this day — please try another date." />
              ) : (
                <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
                  {slots
                    .filter((s) => s.available)
                    .map((s) => (
                      <button
                        key={s.start}
                        type="button"
                        onClick={() => onSelectSlot(s)}
                        className={cn(
                          "rounded-lg border py-2.5 text-sm transition-all",
                          selectedSlot?.start === s.start
                            ? "border-ink bg-ink text-cream"
                            : "border-border bg-card hover:border-gold"
                        )}
                      >
                        {formatSlotTime(s.start)}
                      </button>
                    ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// -----------------------------------------------------------------------
// Step 5 — Customer details
// -----------------------------------------------------------------------
function StepDetails({
  firstName,
  lastName,
  email,
  phone,
  notes,
  setFirstName,
  setLastName,
  setEmail,
  setPhone,
  setNotes,
  summary,
  submitError,
}: {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  notes: string;
  setFirstName: (v: string) => void;
  setLastName: (v: string) => void;
  setEmail: (v: string) => void;
  setPhone: (v: string) => void;
  setNotes: (v: string) => void;
  summary: {
    branch: Branch | null;
    service: Service | null;
    barber: Barber | null;
    noPreference: boolean;
    date: string | null;
    slot: AvailabilitySlot | null;
  };
  submitError: string | null;
}) {
  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_360px]">
      <div>
        <StepHeading title="Your details" />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="First name">
            <input
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              className="input"
              placeholder="Jane"
            />
          </Field>
          <Field label="Last name">
            <input
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              className="input"
              placeholder="Doe"
            />
          </Field>
          <Field label="Email">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="input"
              placeholder="jane@example.com"
            />
          </Field>
          <Field label="Phone">
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="input"
              placeholder="07700 900123"
            />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Notes (optional)">
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="input min-h-[96px] resize-none"
                placeholder="Anything your barber should know?"
              />
            </Field>
          </div>
        </div>

        {submitError && (
          <div className="mt-6 rounded-xl border border-danger/30 bg-danger/5 p-4 text-sm text-danger">
            {submitError}
          </div>
        )}
      </div>

      <div className="h-fit rounded-2xl border border-border bg-cream-deep p-6">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gold">
          Booking summary
        </p>
        <dl className="mt-4 space-y-3 text-sm">
          <SummaryRow label="Branch" value={summary.branch?.name ?? "—"} />
          <SummaryRow label="Style" value={summary.service?.name ?? "—"} />
          <SummaryRow
            label="Barber"
            value={
              summary.noPreference
                ? "No preference"
                : summary.barber
                ? fullName(summary.barber.first_name, summary.barber.last_name)
                : "—"
            }
          />
          <SummaryRow
            label="When"
            value={
              summary.date && summary.slot
                ? `${formatFriendlyDate(summary.date)} at ${formatSlotTime(summary.slot.start)}`
                : "—"
            }
          />
          {summary.service && (
            <SummaryRow
              label="Price"
              value={formatPrice(summary.service.price, summary.service.price_type)}
            />
          )}
        </dl>
      </div>
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-border/70 pb-3">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right font-medium text-ink">{value}</dd>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-muted">
        {label}
      </span>
      {children}
    </label>
  );
}

function StepHeading({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="mb-8">
      <h2 className="font-display text-2xl text-ink md:text-3xl">{title}</h2>
      {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
    </div>
  );
}

function StepSkeleton({ small }: { small?: boolean }) {
  return (
    <div className={cn("grid gap-4", small ? "col-span-full" : "sm:grid-cols-2")}>
      {Array.from({ length: small ? 2 : 4 }).map((_, i) => (
        <div key={i} className="h-24 animate-pulse rounded-2xl bg-cream-deep" />
      ))}
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-border p-10 text-center text-sm text-muted">
      {message}
    </div>
  );
}
