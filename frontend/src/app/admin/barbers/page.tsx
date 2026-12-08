"use client";

import { useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { useAdminSession } from "@/lib/adminAuth";
import type { Barber, Branch, Service, WorkingHour } from "@/lib/types";
import { cn, fullName } from "@/lib/utils";
import { Button } from "@/components/ui/Button";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export default function AdminBarbersPage() {
  const { token } = useAdminSession();
  const [barbers, setBarbers] = useState<Barber[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [selectedId, setSelectedId] = useState<number | "new" | null>(null);
  const [newBranchId, setNewBranchId] = useState<number | undefined>(undefined);
  const [loading, setLoading] = useState(true);

  function reload() {
    if (!token) return;
    api.adminBarbers(token).then((list) => setBarbers(list.filter((b) => b.is_active))).catch(() => {}).finally(() => setLoading(false));
  }

  useEffect(() => {
    api.branches().then(setBranches).catch(() => {});
    api.services().then(setServices).catch(() => {});
  }, []);

  useEffect(reload, [token]);

  const selected = typeof selectedId === "number" ? barbers.find((b) => b.id === selectedId) ?? null : null;

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="font-display text-3xl text-ink">Barbers</h1>
        <Button type="button" size="sm" onClick={() => { setNewBranchId(undefined); setSelectedId("new"); }}>
          + New barber
        </Button>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[280px_1fr]">
        <div className="space-y-2">
          {loading && <p className="text-muted">Loading…</p>}
          {branches.map((branch) => {
            const list = barbers.filter((b) => b.branch_id === branch.id);
            return (
              <div key={branch.id} className="mb-4">
                <p className="mb-1 px-2 text-xs font-semibold uppercase tracking-wide text-gold">
                  {branch.name}
                </p>
                {list.map((b) => (
                  <button
                    key={b.id}
                    onClick={() => setSelectedId(b.id)}
                    className={cn(
                      "block w-full rounded-lg px-3 py-2 text-left text-sm transition-colors",
                      selectedId === b.id ? "bg-ink text-cream" : "hover:bg-cream-deep text-ink-soft"
                    )}
                  >
                    {fullName(b.first_name, b.last_name)}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => { setNewBranchId(branch.id); setSelectedId("new"); }}
                  className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-gold"
                >
                  + Add barber here
                </button>
              </div>
            );
          })}
        </div>

        <div>
          {selectedId === "new" && (
            <BarberForm
              key={newBranchId ?? "any"}
              initialBranchId={newBranchId}
              token={token}
              branches={branches}
              services={services}
              onSaved={() => {
                reload();
                setSelectedId(null);
              }}
            />
          )}
          {selected && (
            <BarberDetail
              key={selected.id}
              barber={selected}
              branches={branches}
              services={services}
              token={token}
              onRemoved={() => {
                setBarbers((prev) => prev.filter((b) => b.id !== selected.id));
                setSelectedId(null);
              }}
              onSaved={(updated) => {
                setBarbers((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
              }}
            />
          )}
          {!selectedId && (
            <p className="text-muted">Select a barber from the list, or add a new one.</p>
          )}
        </div>
      </div>
    </div>
  );
}

function BarberForm({
  token,
  branches,
  services,
  initialBranchId,
  onSaved,
}: {
  token: string | null;
  branches: Branch[];
  services: Service[];
  initialBranchId?: number;
  onSaved: (b: Barber) => void;
}) {
  const [branchId, setBranchId] = useState(initialBranchId ?? branches[0]?.id ?? 0);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [bio, setBio] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [serviceIds, setServiceIds] = useState<number[]>(() => services.map((s) => s.id));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleService(id: number) {
    setServiceIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function submit() {
    if (!token || !firstName.trim() || !lastName.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const created = await api.adminCreateBarber(token, {
        branch_id: branchId,
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        email: email || undefined,
        phone: phone || undefined,
        bio: bio || undefined,
        image_url: imageUrl || undefined,
        service_ids: serviceIds,
      });
      onSaved(created);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to create barber.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-6">
      <h2 className="font-display text-xl text-ink">New barber</h2>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <select value={branchId} onChange={(e) => setBranchId(Number(e.target.value))} className="input">
          {branches.map((b) => (
            <option key={b.id} value={b.id}>{b.name}</option>
          ))}
        </select>
        <div />
        <input value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder="First name" className="input" />
        <input value={lastName} onChange={(e) => setLastName(e.target.value)} placeholder="Last name" className="input" />
        <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" className="input" />
        <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone" className="input" />
        <input
          value={imageUrl}
          onChange={(e) => setImageUrl(e.target.value)}
          placeholder="/images/barbers/shared-texture.jpg (never a face)"
          className="input sm:col-span-2"
        />
        <textarea value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Bio" className="input min-h-[80px] sm:col-span-2" />
      </div>

      <p className="mt-5 text-xs font-semibold uppercase tracking-wide text-muted">Offers these services</p>
      <div className="mt-2 grid max-h-52 gap-1 overflow-y-auto sm:grid-cols-2">
        {services.map((s) => (
          <label key={s.id} className="flex items-center gap-2 text-sm text-ink-soft">
            <input type="checkbox" checked={serviceIds.includes(s.id)} onChange={() => toggleService(s.id)} />
            {s.name}
          </label>
        ))}
      </div>

      {error && <p className="mt-3 text-sm text-danger">{error}</p>}
      <Button type="button" size="sm" className="mt-5" onClick={submit} disabled={saving}>
        {saving ? "Creating…" : "Create barber"}
      </Button>
    </div>
  );
}

function BarberDetail({
  barber,
  branches,
  services,
  token,
  onSaved,
  onRemoved,
}: {
  barber: Barber;
  branches: Branch[];
  services: Service[];
  token: string | null;
  onSaved: (b: Barber) => void;
  onRemoved: () => void;
}) {
  const [firstName, setFirstName] = useState(barber.first_name);
  const [lastName, setLastName] = useState(barber.last_name);
  const [branchId, setBranchId] = useState(barber.branch_id);
  const [email, setEmail] = useState(barber.email ?? "");
  // null until loaded, so saving can't wipe the list by accident.
  const [serviceIds, setServiceIds] = useState<number[] | null>(null);
  const [saved, setSaved] = useState(false);
  const [hoursError, setHoursError] = useState<string | null>(null);

  useEffect(() => {
    api
      .barberServices(barber.id)
      .then((list) => setServiceIds(list.map((s) => s.id)))
      .catch(() => setError("Could not load this barber's services."));
  }, [barber.id]);
  const [phone, setPhone] = useState(barber.phone ?? "");
  const [bio, setBio] = useState(barber.bio ?? "");
  const [imageUrl, setImageUrl] = useState(barber.image_url ?? "");
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [hours, setHours] = useState<WorkingHour[]>([]);
  const [hoursLoading, setHoursLoading] = useState(true);
  const [hoursSaving, setHoursSaving] = useState(false);

  const [timeOffStart, setTimeOffStart] = useState("");
  const [timeOffEnd, setTimeOffEnd] = useState("");
  const [timeOffReason, setTimeOffReason] = useState("");
  const [timeOffSaving, setTimeOffSaving] = useState(false);
  const [timeOffMessage, setTimeOffMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    setHoursLoading(true);
    api
      .adminWorkingHours(token, barber.id)
      .then((data) => {
        const byDay = new Map(data.map((h) => [h.day_of_week, h]));
        setHours(
          DAYS.map((_, i) => byDay.get(i) ?? { day_of_week: i, start_time: "10:00", end_time: "21:00", is_available: false })
        );
      })
      .catch(() => setHoursError("Could not load working hours. Reload the page before changing them."))
      .finally(() => setHoursLoading(false));
  }, [token, barber.id]);

  async function saveProfile() {
    if (!token) return;
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const updated = await api.adminUpdateBarber(token, barber.id, {
        branch_id: branchId,
        email: email.trim() || null,
        ...(serviceIds ? { service_ids: serviceIds } : {}),
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        phone: phone || null,
        bio: bio || null,
        image_url: imageUrl || null,
      });
      onSaved(updated);
      setSaved(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to save.");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!token) return;
    if (!window.confirm(`Remove ${fullName(barber.first_name, barber.last_name)}? This cannot be undone.`)) return;
    setRemoving(true);
    setRemoveError(null);
    try {
      await api.adminRemoveBarber(token, barber.id);
      onRemoved();
    } catch (err) {
      setRemoveError(err instanceof ApiError ? err.message : "Failed to remove barber.");
      setRemoving(false);
    }
  }

  async function saveHours() {
    if (!token) return;
    setHoursSaving(true);
    setHoursError(null);
    try {
      const updated = await api.adminSetWorkingHours(token, barber.id, hours);
      const byDay = new Map(updated.map((h) => [h.day_of_week, h]));
      setHours(DAYS.map((_, i) => byDay.get(i) ?? hours[i]));
    } catch (err) {
      setHoursError(err instanceof ApiError ? err.message : "Failed to save working hours.");
    } finally {
      setHoursSaving(false);
    }
  }

  async function submitTimeOff() {
    if (!token || !timeOffStart || !timeOffEnd) return;
    setTimeOffSaving(true);
    setTimeOffMessage(null);
    try {
      await api.adminBarberTimeOff(token, barber.id, {
        start_datetime: timeOffStart,
        end_datetime: timeOffEnd,
        reason: timeOffReason || undefined,
      });
      setTimeOffMessage("Time off recorded — affected bookings were cancelled and customers notified.");
      setTimeOffStart("");
      setTimeOffEnd("");
      setTimeOffReason("");
    } catch (err) {
      setTimeOffMessage(err instanceof ApiError ? err.message : "Failed to record time off.");
    } finally {
      setTimeOffSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-border bg-card p-6">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl text-ink">
            {fullName(barber.first_name, barber.last_name)}
          </h2>
          <button
            type="button"
            onClick={remove}
            disabled={removing}
            className="text-xs font-semibold uppercase tracking-wide text-danger disabled:opacity-40"
          >
            {removing ? "Removing…" : "Remove barber"}
          </button>
        </div>
        {removeError && (
          <p className="mt-3 rounded-lg border border-danger/30 bg-danger/5 p-3 text-sm text-danger">{removeError}</p>
        )}
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="block sm:col-span-2">
            <span className="mb-1 block text-xs uppercase tracking-wide text-muted">Branch</span>
            <select value={branchId} onChange={(e) => setBranchId(Number(e.target.value))} className="input">
              {branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </label>
          <input value={firstName} onChange={(e) => setFirstName(e.target.value)} className="input" />
          <input value={lastName} onChange={(e) => setLastName(e.target.value)} className="input" />
          <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" placeholder="Email" className="input" />
          <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone" className="input" />
          <input
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            placeholder="Shared graphic URL (never a face)"
            className="input"
          />
          <textarea value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Bio" className="input min-h-[80px] sm:col-span-2" />
        </div>
        <p className="mt-5 text-xs font-semibold uppercase tracking-wide text-muted">Offers these services</p>
        <div className="mt-2 grid max-h-52 gap-1 overflow-y-auto sm:grid-cols-2">
          {services.map((s) => (
            <label key={s.id} className="flex items-center gap-2 text-sm text-ink-soft">
              <input
                type="checkbox"
                disabled={!serviceIds}
                checked={serviceIds?.includes(s.id) ?? false}
                onChange={() =>
                  setServiceIds((prev) =>
                    prev && (prev.includes(s.id) ? prev.filter((x) => x !== s.id) : [...prev, s.id])
                  )
                }
              />
              {s.name}
            </label>
          ))}
        </div>

        {error && <p className="mt-3 text-sm text-danger">{error}</p>}
        {saved && <p className="mt-3 text-sm text-success">Barber saved.</p>}
        <Button type="button" size="sm" className="mt-4" onClick={saveProfile} disabled={saving}>
          {saving ? "Saving…" : "Save barber"}
        </Button>
      </div>

      <div className="rounded-2xl border border-border bg-card p-6">
        <h3 className="font-display text-lg text-ink">Working hours</h3>
        {hoursError && <p className="mt-3 text-sm text-danger">{hoursError}</p>}
        {hoursLoading ? (
          <p className="mt-3 text-muted">Loading…</p>
        ) : (
          <div className="mt-4 space-y-2">
            {hours.map((h, i) => (
              <div key={i} className="grid grid-cols-[100px_1fr_1fr_auto] items-center gap-3">
                <span className="text-sm text-ink-soft">{DAYS[i]}</span>
                <input
                  type="time"
                  value={h.start_time.slice(0, 5)}
                  disabled={!h.is_available}
                  onChange={(e) =>
                    setHours((prev) => prev.map((x, idx) => (idx === i ? { ...x, start_time: e.target.value } : x)))
                  }
                  className="input disabled:opacity-40"
                />
                <input
                  type="time"
                  value={h.end_time.slice(0, 5)}
                  disabled={!h.is_available}
                  onChange={(e) =>
                    setHours((prev) => prev.map((x, idx) => (idx === i ? { ...x, end_time: e.target.value } : x)))
                  }
                  className="input disabled:opacity-40"
                />
                <label className="flex items-center gap-1 text-xs">
                  <input
                    type="checkbox"
                    checked={h.is_available}
                    onChange={(e) =>
                      setHours((prev) => prev.map((x, idx) => (idx === i ? { ...x, is_available: e.target.checked } : x)))
                    }
                  />
                  Working
                </label>
              </div>
            ))}
            <Button type="button" size="sm" className="mt-2" onClick={saveHours} disabled={hoursSaving || hours.length === 0}>
              {hoursSaving ? "Saving…" : "Save hours"}
            </Button>
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-border bg-card p-6">
        <h3 className="font-display text-lg text-ink">Record time off</h3>
        <p className="text-xs text-muted">
          Cancels any overlapping bookings and queues a customer notification.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-xs uppercase tracking-wide text-muted">From</span>
            <input type="datetime-local" value={timeOffStart} onChange={(e) => setTimeOffStart(e.target.value)} className="input" />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs uppercase tracking-wide text-muted">To</span>
            <input type="datetime-local" value={timeOffEnd} onChange={(e) => setTimeOffEnd(e.target.value)} className="input" />
          </label>
          <input
            value={timeOffReason}
            onChange={(e) => setTimeOffReason(e.target.value)}
            placeholder="Reason (optional)"
            className="input sm:col-span-2"
          />
        </div>
        {timeOffMessage && <p className="mt-3 text-sm text-ink-soft">{timeOffMessage}</p>}
        <Button type="button" size="sm" className="mt-4" onClick={submitTimeOff} disabled={timeOffSaving}>
          {timeOffSaving ? "Submitting…" : "Submit time off"}
        </Button>
      </div>
    </div>
  );
}
