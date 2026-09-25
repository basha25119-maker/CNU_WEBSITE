"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAdminSession } from "@/lib/adminAuth";
import type { NotificationRow } from "@/lib/types";
import { cn } from "@/lib/utils";

const STATUS_STYLES: Record<string, string> = {
  SENT: "bg-green-100 text-green-800",
  PENDING: "bg-amber-100 text-amber-800",
  FAILED: "bg-red-100 text-red-800",
};

export default function AdminNotificationsPage() {
  const { token } = useAdminSession();
  const [rows, setRows] = useState<NotificationRow[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!token) return;
    setLoading(true);
    api
      .adminNotifications(token, statusFilter || undefined)
      .then(setRows)
      .catch(() => setRows([]))
      .finally(() => setLoading(false));
  }, [token, statusFilter]);

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="font-display text-3xl text-ink">Notifications</h1>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input w-auto">
          <option value="">All statuses</option>
          <option value="SENT">Sent</option>
          <option value="PENDING">Pending</option>
          <option value="FAILED">Failed</option>
        </select>
      </div>

      <div className="mt-6 space-y-3">
        {loading && <p className="text-muted">Loading…</p>}
        {!loading && rows.length === 0 && (
          <p className="rounded-2xl border border-dashed border-border p-10 text-center text-muted">
            No notifications yet.
          </p>
        )}
        {rows.map((n) => (
          <div key={n.id} className="rounded-xl border border-border bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium text-ink">
                {n.type} &middot; {n.channel} &middot; {n.recipient}
              </p>
              <span className={cn("rounded-full px-3 py-1 text-xs font-semibold uppercase", STATUS_STYLES[n.status] ?? "bg-stone-100 text-stone-700")}>
                {n.status}
              </span>
            </div>
            {n.subject && <p className="mt-1 text-sm text-ink-soft">{n.subject}</p>}
            <p className="mt-1 text-sm text-muted line-clamp-2">{n.message}</p>
            <p className="mt-2 text-xs text-muted">
              {new Date(n.created_at).toLocaleString("en-GB")}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
