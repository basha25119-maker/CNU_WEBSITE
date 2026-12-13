"use client";

import { useEffect, useMemo, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { useAdminSession } from "@/lib/adminAuth";
import type { Appointment, AppointmentStatus, Barber, Branch, Service } from "@/lib/types";
import { cn, fullName } from "@/lib/utils";
import { BookingDetails } from "./BookingDetails";

const STATUSES: AppointmentStatus[] = [
  "BOOKED",
  "CONFIRMED",
  "COMPLETED",
  "CANCELLED",
  "NO_SHOW",
];

const STATUS_STYLES: Record<AppointmentStatus, string> = {
  BOOKED: "bg-amber-100 text-amber-800",
  CONFIRMED: "bg-blue-100 text-blue-800",
  COMPLETED: "bg-green-100 text-green-800",
  CANCELLED: "bg-stone-200 text-stone-600",
  NO_SHOW: "bg-red-100 text-red-800",
};

export default function AdminAppointmentsPage() {
  const { token } = useAdminSession();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [barbers, setBarbers] = useState<Barber[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [branchFilter, setBranchFilter] = useState<string>("");
  const [updating, setUpdating] = useState<number | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);

  useEffect(() => {
    api.branches().then(setBranches).catch(() => {});
    if (token) api.adminBarbers(token).then(setBarbers).catch(() => {});
    api.services().then(setServices).catch(() => {});
  }, [token]);

  useEffect(() => {
    if (!token) return;
    setLoading(true);
    api
      .adminAppointments(token, {
        status_filter: statusFilter || undefined,
        branch_id: branchFilter ? Number(branchFilter) : undefined,
      })
      .then(setAppointments)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Failed to load appointments."))
      .finally(() => setLoading(false));
  }, [token, statusFilter, branchFilter]);

  const branchMap = useMemo(() => Object.fromEntries(branches.map((b) => [b.id, b])), [branches]);
  const barberMap = useMemo(() => Object.fromEntries(barbers.map((b) => [b.id, b])), [barbers]);
  const serviceMap = useMemo(() => Object.fromEntries(services.map((s) => [s.id, s])), [services]);

  async function updateStatus(id: number, status: AppointmentStatus) {
    if (!token) return;
    const current = appointments.find((a) => a.id === id);
    if (
      status === "CANCELLED" &&
      current &&
      ["BOOKED", "CONFIRMED"].includes(current.status) &&
      !window.confirm(`Cancel ${current.booking_reference}? The customer will be emailed.`)
    ) {
      return;
    }
    setUpdating(id);
    try {
      const updated = await api.adminUpdateAppointmentStatus(token, id, status);
      setAppointments((prev) => prev.map((a) => (a.id === id ? updated : a)));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to update status.");
    } finally {
      setUpdating(null);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl text-ink">Appointments</h1>
          <p className="text-sm text-muted">{appointments.length} results</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="input w-auto"
          >
            <option value="">All statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="input w-auto"
          >
            <option value="">All branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <p className="mt-4 rounded-lg border border-danger/30 bg-danger/5 p-3 text-sm text-danger">
          {error}
        </p>
      )}

      {openId !== null && token && (
        <BookingDetails key={openId} appointmentId={openId} token={token} onClose={() => setOpenId(null)} />
      )}

      <div className="mt-6 overflow-x-auto rounded-2xl border border-border bg-card">
        <table className="w-full text-left text-sm">
          <thead className="bg-cream-deep text-xs uppercase tracking-wide text-muted">
            <tr>
              <th className="px-5 py-3">Reference</th>
              <th className="px-5 py-3">When</th>
              <th className="px-5 py-3">Branch</th>
              <th className="px-5 py-3">Barber</th>
              <th className="px-5 py-3">Service</th>
              <th className="px-5 py-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={6} className="px-5 py-10 text-center text-muted">
                  Loading…
                </td>
              </tr>
            )}
            {!loading && appointments.length === 0 && (
              <tr>
                <td colSpan={6} className="px-5 py-10 text-center text-muted">
                  No appointments match these filters.
                </td>
              </tr>
            )}
            {!loading &&
              appointments.map((a) => {
                const barber = barberMap[a.barber_id];
                const serviceNames = a.service_ids.map((id) => serviceMap[id]?.name ?? id).join(", ");
                const branch = branchMap[a.branch_id];
                return (
                  <tr
                    key={a.id}
                    onClick={() => setOpenId(a.id)}
                    className="cursor-pointer border-t border-border hover:bg-cream-deep/60"
                  >
                    <td className="px-5 py-4 font-medium text-ink">
                      <button type="button" className="font-medium text-gold underline underline-offset-2">
                        {a.booking_reference}
                      </button>
                    </td>
                    <td className="px-5 py-4 text-ink-soft">
                      {new Date(a.start_datetime).toLocaleString("en-GB", {
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </td>
                    <td className="px-5 py-4 text-ink-soft">{branch?.name ?? a.branch_id}</td>
                    <td className="px-5 py-4 text-ink-soft">
                      {barber ? fullName(barber.first_name, barber.last_name) : a.barber_id}
                    </td>
                    <td className="px-5 py-4 text-ink-soft">{serviceNames}</td>
                    {/* Changing the status must not also open the details. */}
                    <td className="px-5 py-4" onClick={(e) => e.stopPropagation()}>
                      <select
                        value={a.status}
                        disabled={updating === a.id}
                        onChange={(e) => updateStatus(a.id, e.target.value as AppointmentStatus)}
                        className={cn(
                          "rounded-full border-0 px-3 py-1 text-xs font-semibold uppercase",
                          STATUS_STYLES[a.status]
                        )}
                      >
                        {STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
