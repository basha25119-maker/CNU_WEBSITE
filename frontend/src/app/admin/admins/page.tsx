"use client";

import { useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { storeSession, useAdminSession } from "@/lib/adminAuth";
import type { AdminInfo } from "@/lib/types";
import { Button } from "@/components/ui/Button";
import { PasswordInput } from "@/components/ui/PasswordInput";

export default function AdminAdminsPage() {
  const { token, admin: me, setAdmin: setMe } = useAdminSession();
  const [admins, setAdmins] = useState<AdminInfo[]>([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    api
      .adminList(token)
      .then(setAdmins)
      .catch(() => setError("Failed to load admins."));
  }, [token]);

  async function remove(target: AdminInfo) {
    if (!token) return;
    if (!window.confirm(`Remove ${target.name} (${target.email})? They will lose access immediately.`)) return;
    setError(null);
    setMessage(null);
    try {
      await api.adminRemove(token, target.id);
      setAdmins((prev) => prev.filter((a) => a.id !== target.id));
      setMessage(`Admin ${target.email} removed.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to remove admin.");
    }
  }

  function saved(updated: AdminInfo) {
    setAdmins((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
    if (token && me?.id === updated.id) {
      storeSession(token, updated);
      setMe(updated);
    }
    setError(null);
    setMessage(`Admin ${updated.email} saved.`);
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setError(null);
    setMessage(null);
    if (password !== repeat) {
      setError("Passwords do not match.");
      return;
    }
    setSaving(true);
    try {
      const created = await api.adminCreate(token, {
        name: name.trim(),
        email: email.trim(),
        password,
      });
      setAdmins((prev) => [...prev, created]);
      setMessage(`Admin ${created.email} created.`);
      setName("");
      setEmail("");
      setPassword("");
      setRepeat("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to create admin.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <h1 className="font-display text-3xl text-ink">Admins</h1>
      <p className="text-sm text-muted">
        Every admin has full access to bookings, barbers, services and branches.
      </p>

      <ul className="mt-6 divide-y divide-border rounded-2xl border border-border bg-card">
        {admins.map((a) => (
          <AdminRow
            key={a.id}
            admin={a}
            isMe={me?.id === a.id}
            token={token}
            onSaved={saved}
            onRemove={() => remove(a)}
          />
        ))}
      </ul>

      {error && <p className="mt-3 text-sm text-danger">{error}</p>}
      {message && <p className="mt-3 text-sm text-success">{message}</p>}

      <form onSubmit={create} className="mt-8 max-w-xl rounded-2xl border border-border bg-card p-6">
        <h2 className="font-display text-xl text-ink">New admin</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" className="input" />
          <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" className="input" />
          <PasswordInput required minLength={10} maxLength={72} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password (10+ characters)" />
          <PasswordInput required autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} placeholder="Repeat password" />
        </div>
        <Button type="submit" size="sm" className="mt-4" disabled={saving}>
          {saving ? "Creating…" : "Create admin"}
        </Button>
      </form>
    </div>
  );
}

function AdminRow({
  admin,
  isMe,
  token,
  onSaved,
  onRemove,
}: {
  admin: AdminInfo;
  isMe: boolean;
  token: string | null;
  onSaved: (a: AdminInfo) => void;
  onRemove: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(admin.name);
  const [email, setEmail] = useState(admin.email);
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function open() {
    setName(admin.name);
    setEmail(admin.email);
    setPassword("");
    setError(null);
    setEditing(true);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setSaving(true);
    setError(null);
    try {
      const updated = await api.adminUpdate(token, admin.id, {
        name: name.trim(),
        email: email.trim(),
        password: password || undefined,
      });
      setEditing(false);
      onSaved(updated);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to save admin.");
    } finally {
      setSaving(false);
    }
  }

  if (!editing) {
    return (
      <li className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
        <div>
          <p className="font-medium text-ink">
            {admin.name}
            {isMe && <span className="ml-2 text-xs text-muted">(you)</span>}
          </p>
          <p className="text-muted">{admin.email}</p>
        </div>
        <div className="flex gap-4 text-xs font-semibold uppercase tracking-wide">
          <button type="button" onClick={open} className="text-gold">
            Edit
          </button>
          {!isMe && (
            <button type="button" onClick={onRemove} className="text-danger">
              Remove
            </button>
          )}
        </div>
      </li>
    );
  }

  return (
    <li className="px-5 py-4">
      <form onSubmit={save} className="grid gap-3 sm:grid-cols-3">
        <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" className="input" />
        <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" className="input" />
        <PasswordInput minLength={10} maxLength={72} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="New password (optional)" />
        {error && <p className="text-sm text-danger sm:col-span-3">{error}</p>}
        <div className="flex gap-2 sm:col-span-3">
          <Button type="submit" size="sm" disabled={saving}>
            {saving ? "Saving…" : "Save"}
          </Button>
          <Button type="button" size="sm" variant="ghost" className="border border-ink/15" onClick={() => setEditing(false)}>
            Cancel
          </Button>
        </div>
      </form>
    </li>
  );
}
