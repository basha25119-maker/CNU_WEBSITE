"use client";

import { useEffect, useState } from "react";
import { api, ApiError, imageUrl } from "@/lib/api";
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
  const [uploading, setUploading] = useState(false);

  async function changePhoto(action: () => Promise<Service>) {
    setUploading(true);
    setError(null);
    try {
      onSaved(await action());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not change the photo.");
    } finally {
      setUploading(false);
    }
  }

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
      <div className="col-span-full flex flex-wrap items-center gap-4">
        {service.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imageUrl(service.image_url, "")} alt={service.name} className="h-14 w-20 rounded-lg object-cover" />
        ) : (
          <span className="flex h-14 w-20 items-center justify-center rounded-lg bg-cream-deep text-[10px] text-muted">
            No photo
          </span>
        )}
        <label className="cursor-pointer text-xs font-semibold uppercase tracking-wide text-gold">
          {uploading ? "Please wait…" : service.image_url ? "Replace photo" : "Add photo"}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            disabled={uploading || !token}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file && token) changePhoto(() => api.adminUploadServiceImage(token, service.id, file));
            }}
          />
        </label>
        {service.image_url && (
          <button
            type="button"
            disabled={uploading || !token}
            className="text-xs font-semibold uppercase tracking-wide text-danger"
            onClick={() => {
              if (token && window.confirm(`Remove the photo from ${service.name}?`)) {
                changePhoto(() => api.adminUpdateService(token, service.id, { image_url: null }));
              }
            }}
          >
            Remove photo
          </button>
        )}
      </div>
      {error && <p className="col-span-full text-xs text-danger">{error}</p>}
    </div>
  );
}

function NewServiceForm({ token, onCreated }: { token: string | null; onCreated: () => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<ServiceCategory>("HAIRCUT");
  const [audience, setAudience] = useState<ServiceAudience>("ALL");
  const [duration, setDuration] = useState("35");
  const [price, setPrice] = useState("");
  const [priceType, setPriceType] = useState<"FIXED" | "ASK_IN_SHOP">("FIXED");
  const [photo, setPhoto] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create() {
    if (!token || !name.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const created = await api.adminCreateService(token, {
        name: name.trim(),
        category,
        audience,
        duration_minutes: Number(duration),
        price: priceType === "ASK_IN_SHOP" ? null : Number(price) || null,
        price_type: priceType,
      });
      let photoFailed: string | null = null;
      if (photo) {
        try {
          await api.adminUploadServiceImage(token, created.id, photo);
        } catch (err) {
          photoFailed = err instanceof ApiError ? err.message : "Upload failed.";
        }
      }
      setName("");
      setPrice("");
      setPhoto(null);
      onCreated();
      if (photoFailed) {
        window.alert(`The service was created, but the photo was not added: ${photoFailed}`);
      }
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
      <label className="block text-xs text-muted sm:col-span-3">
        Photo (optional): JPG, PNG or WebP, landscape, up to 5 MB
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => setPhoto(e.target.files?.[0] ?? null)}
          className="mt-1 block text-sm text-ink-soft"
        />
      </label>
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
