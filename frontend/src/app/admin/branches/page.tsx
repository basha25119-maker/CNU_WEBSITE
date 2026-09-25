"use client";

import { useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { useAdminSession } from "@/lib/adminAuth";
import type { Branch } from "@/lib/types";
import { Button } from "@/components/ui/Button";

export default function AdminBranchesPage() {
  const { token } = useAdminSession();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.branches().then(setBranches).catch(() => {}).finally(() => setLoading(false));
  }, []);

  if (loading) return <p className="text-muted">Loading…</p>;

  return (
    <div>
      <h1 className="font-display text-3xl text-ink">Branches</h1>
      <p className="text-sm text-muted">
        Update contact details, coordinates, and imagery. Names come from the
        backend seed and aren&apos;t editable here.
      </p>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        {branches.map((b) => (
          <BranchEditor
            key={b.id}
            branch={b}
            token={token}
            onSaved={(updated) =>
              setBranches((prev) => prev.map((x) => (x.id === updated.id ? updated : x)))
            }
          />
        ))}
      </div>
    </div>
  );
}

function BranchEditor({
  branch,
  token,
  onSaved,
}: {
  branch: Branch;
  token: string | null;
  onSaved: (b: Branch) => void;
}) {
  const [phone, setPhone] = useState(branch.phone ?? "");
  const [imageUrl, setImageUrl] = useState(branch.image_url ?? "");
  const [latitude, setLatitude] = useState(branch.latitude?.toString() ?? "");
  const [longitude, setLongitude] = useState(branch.longitude?.toString() ?? "");
  const [isActive, setIsActive] = useState(branch.is_active);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function save() {
    if (!token) return;
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const updated = await api.adminUpdateBranch(token, branch.id, {
        phone: phone || null,
        image_url: imageUrl || null,
        latitude: latitude ? Number(latitude) : null,
        longitude: longitude ? Number(longitude) : null,
        is_active: isActive,
      });
      onSaved(updated);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to save branch.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-6">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-xl text-ink">{branch.name}</h2>
        <label className="flex items-center gap-2 text-xs uppercase tracking-wide text-muted">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
          />
          Active
        </label>
      </div>
      <p className="mt-1 text-sm text-muted">
        {branch.address_line1}, {branch.city} {branch.postcode}
      </p>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <LabeledInput label="Phone" value={phone} onChange={setPhone} placeholder="020 3488 0001" />
        <LabeledInput label="Image URL" value={imageUrl} onChange={setImageUrl} placeholder="/images/branches/ilford.jpg" />
        <LabeledInput label="Latitude" value={latitude} onChange={setLatitude} placeholder="51.5577" />
        <LabeledInput label="Longitude" value={longitude} onChange={setLongitude} placeholder="0.0768" />
      </div>

      {error && <p className="mt-3 text-sm text-danger">{error}</p>}

      <div className="mt-5 flex items-center gap-3">
        <Button type="button" size="sm" onClick={save} disabled={saving}>
          {saving ? "Saving…" : "Save changes"}
        </Button>
        {saved && <span className="text-xs text-green-700">Saved</span>}
      </div>
    </div>
  );
}

function LabeledInput({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-muted">
        {label}
      </span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="input"
      />
    </label>
  );
}
