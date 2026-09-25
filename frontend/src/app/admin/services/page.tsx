"use client";

import { useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { useAdminSession } from "@/lib/adminAuth";
import type { Service, ServiceAudience, ServiceCategory } from "@/lib/types";
import { CATEGORY_LABELS } from "@/lib/utils";
import { Button } from "@/components/ui/Button";

const CATEGORIES = Object.keys(CATEGORY_LABELS) as ServiceCategory[];
const AUDIENCES: ServiceAudience[] = ["MEN", "KIDS", "OAP", "ALL"];

export default function AdminServicesPage() {
  const { token } = useAdminSession();
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);

  function reload() {
    api.services().then(setServices).catch(() => {}).finally(() => setLoading(false));
  }

  useEffect(reload, []);

  return (
    <div>
      <h1 className="font-display text-3xl text-ink">Services</h1>
      <p className="text-sm text-muted">Create and update the service menu.</p>

      <NewServiceForm token={token} onCreated={reload} />

      {loading ? (
        <p className="mt-8 text-muted">Loading…</p>
      ) : (
        <div className="mt-8 grid gap-4">
          {services.map((s) => (
            <ServiceRow
              key={s.id}
              service={s}
              token={token}
              onSaved={(updated) =>
                setServices((prev) => prev.map((x) => (x.id === updated.id ? updated : x)))
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}

function ServiceRow({
  service,
  token,
  onSaved,
}: {
  service: Service;
  token: string | null;
  onSaved: (s: Service) => void;
}) {
  const [name, setName] = useState(service.name);
  const [price, setPrice] = useState(service.price?.toString() ?? "");
  const [priceType, setPriceType] = useState(service.price_type);
  const [duration, setDuration] = useState(service.duration_minutes.toString());
  const [isActive, setIsActive] = useState(service.is_active);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (!token) return;
    setSaving(true);
    setError(null);
    try {
      const updated = await api.adminUpdateService(token, service.id, {
        name,
        price: priceType === "ASK_IN_SHOP" ? null : Number(price) || null,
        price_type: priceType,
        duration_minutes: Number(duration),
        is_active: isActive,
      });
      onSaved(updated);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to save.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid items-center gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-[1fr_120px_140px_100px_80px_auto]">
      <input value={name} onChange={(e) => setName(e.target.value)} className="input" />
      <input
        value={duration}
        onChange={(e) => setDuration(e.target.value)}
        type="number"
        className="input"
        placeholder="mins"
      />
      <select
        value={priceType}
        onChange={(e) => setPriceType(e.target.value as Service["price_type"])}
        className="input"
      >
        <option value="FIXED">Fixed price</option>
        <option value="ASK_IN_SHOP">Ask in shop</option>
      </select>
      <input
        value={price}
        onChange={(e) => setPrice(e.target.value)}
        disabled={priceType === "ASK_IN_SHOP"}
        className="input disabled:opacity-40"
        placeholder="£"
      />
      <label className="flex items-center justify-center gap-1 text-xs">
        <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
        Active
      </label>
      <Button type="button" size="sm" onClick={save} disabled={saving}>
        {saving ? "…" : "Save"}
      </Button>
      {error && <p className="col-span-full text-xs text-danger">{error}</p>}
    </div>
  );
}

function NewServiceForm({ token, onCreated }: { token: string | null; onCreated: () => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<ServiceCategory>("HAIRCUT");
  const [audience, setAudience] = useState<ServiceAudience>("ALL");
  const [duration, setDuration] = useState("30");
  const [price, setPrice] = useState("");
  const [priceType, setPriceType] = useState<"FIXED" | "ASK_IN_SHOP">("FIXED");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create() {
    if (!token || !name.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await api.adminCreateService(token, {
        name: name.trim(),
        category,
        audience,
        duration_minutes: Number(duration),
        price: priceType === "ASK_IN_SHOP" ? null : Number(price) || null,
        price_type: priceType,
      });
      setName("");
      setPrice("");
      onCreated();
      setOpen(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to create service.");
    } finally {
      setSaving(false);
    }
  }

  if (!open) {
    return (
      <Button type="button" variant="ghost" className="mt-6 border border-ink/15" onClick={() => setOpen(true)}>
        + New service
      </Button>
    );
  }

  return (
    <div className="mt-6 grid gap-3 rounded-2xl border border-border bg-cream-deep p-5 sm:grid-cols-3">
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Service name" className="input sm:col-span-2" />
      <select value={category} onChange={(e) => setCategory(e.target.value as ServiceCategory)} className="input">
        {CATEGORIES.map((c) => (
          <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>
        ))}
      </select>
      <select value={audience} onChange={(e) => setAudience(e.target.value as ServiceAudience)} className="input">
        {AUDIENCES.map((a) => (
          <option key={a} value={a}>{a}</option>
        ))}
      </select>
      <input value={duration} onChange={(e) => setDuration(e.target.value)} type="number" placeholder="Duration (mins)" className="input" />
      <select value={priceType} onChange={(e) => setPriceType(e.target.value as "FIXED" | "ASK_IN_SHOP")} className="input">
        <option value="FIXED">Fixed price</option>
        <option value="ASK_IN_SHOP">Ask in shop</option>
      </select>
      {priceType === "FIXED" && (
        <input value={price} onChange={(e) => setPrice(e.target.value)} placeholder="Price (£)" className="input" />
      )}
      {error && <p className="text-xs text-danger sm:col-span-3">{error}</p>}
      <div className="flex gap-2 sm:col-span-3">
        <Button type="button" size="sm" onClick={create} disabled={saving}>
          {saving ? "Creating…" : "Create service"}
        </Button>
        <Button type="button" size="sm" variant="ghost" className="border border-ink/15" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
