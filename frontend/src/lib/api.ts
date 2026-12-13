import {
  ApiError,
  Appointment,
  AppointmentDetails,
  AppointmentCreate,
  AdminInfo,
  AdminLoginResponse,
  Availability,
  Barber,
  Branch,
  NotificationRow,
  Service,
  WorkingHour,
} from "./types";
import { clearSession } from "./adminAuth";

export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export function imageUrl(path: string | null, fallback: string): string {
  if (!path) return fallback;
  return `${API_URL}${path}`;
}

// The website's own server keeps public lists for a minute so page changes
// don't wait on the database. Browsers (booking, admin) always fetch fresh.
const PUBLIC_TTL_MS = 60_000;
const publicCache = new Map<string, { expires: number; data: unknown }>();

async function publicList<T>(path: string): Promise<T> {
  if (typeof window !== "undefined") return request<T>(path);
  const hit = publicCache.get(path);
  if (hit && hit.expires > Date.now()) return hit.data as T;
  const data = await request<T>(path);
  publicCache.set(path, { expires: Date.now() + PUBLIC_TTL_MS, data });
  return data;
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  // For file uploads the browser must set the content type itself.
  const headers: Record<string, string> = {
    ...(options.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
    cache: "no-store",
  });

  if (!res.ok) {
    if (res.status === 401 && token && typeof window !== "undefined") {
      clearSession();
      window.location.href = "/admin/login";
    }
    let code = "UNKNOWN_ERROR";
    let message = "Something went wrong. Please try again.";
    try {
      const body = await res.json();
      if (body?.error) {
        code = body.error.code ?? code;
        message = body.error.message ?? message;
      }
    } catch {
      // non-JSON error body — keep defaults
    }
    throw new ApiError(res.status, code, message);
  }

  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

// ---------------------------------------------------------------------
// Public
// ---------------------------------------------------------------------
export const api = {
  health: () => request<{ status: string; database: boolean }>("/api/health"),

  branches: () => publicList<Branch[]>("/api/branches"),
  branch: (id: number) => request<Branch>(`/api/branches/${id}`),

  services: (params?: { category?: string; audience?: string }) => {
    const qs = new URLSearchParams();
    if (params?.category) qs.set("category", params.category);
    if (params?.audience) qs.set("audience", params.audience);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return publicList<Service[]>(`/api/services${suffix}`);
  },
  service: (id: number) => request<Service>(`/api/services/${id}`),

  barbers: (branchId?: number) => {
    const suffix = branchId ? `?branch_id=${branchId}` : "";
    return publicList<Barber[]>(`/api/barbers${suffix}`);
  },
  barber: (id: number) => request<Barber>(`/api/barbers/${id}`),
  barberServices: (id: number) => request<Service[]>(`/api/barbers/${id}/services`),

  availability: (params: {
    branch_id: number;
    service_ids: number[];
    date: string;
    barber_id?: number | null;
  }) => {
    const qs = new URLSearchParams();
    qs.set("branch_id", String(params.branch_id));
    params.service_ids.forEach((id) => qs.append("service_id", String(id)));
    qs.set("date", params.date);
    if (params.barber_id) qs.set("barber_id", String(params.barber_id));
    return request<Availability>(`/api/availability?${qs.toString()}`);
  },

  createAppointment: (payload: AppointmentCreate) =>
    request<Appointment>("/api/appointments", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  appointmentByReference: (reference: string) =>
    request<Appointment>(`/api/appointments/${reference}`),

  // ---------------------------------------------------------------------
  // Admin
  // ---------------------------------------------------------------------
  adminLogin: (email: string, password: string) =>
    request<AdminLoginResponse>("/api/admin/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),

  adminList: (token: string) => request<AdminInfo[]>("/api/admin/admins", {}, token),

  adminCreate: (
    token: string,
    payload: { name: string; email: string; password: string }
  ) =>
    request<AdminInfo>(
      "/api/admin/admins",
      { method: "POST", body: JSON.stringify(payload) },
      token
    ),

  adminUpdate: (
    token: string,
    id: number,
    payload: { name: string; email: string; password?: string }
  ) =>
    request<AdminInfo>(
      `/api/admin/admins/${id}`,
      { method: "PATCH", body: JSON.stringify(payload) },
      token
    ),

  adminRemove: (token: string, id: number) =>
    request<void>(`/api/admin/admins/${id}`, { method: "DELETE" }, token),

  adminAppointments: (
    token: string,
    params?: {
      status_filter?: string;
      branch_id?: number;
      barber_id?: number;
      date_from?: string;
      date_to?: string;
    }
  ) => {
    const qs = new URLSearchParams();
    if (params?.status_filter) qs.set("status_filter", params.status_filter);
    if (params?.branch_id) qs.set("branch_id", String(params.branch_id));
    if (params?.barber_id) qs.set("barber_id", String(params.barber_id));
    if (params?.date_from) qs.set("date_from", params.date_from);
    if (params?.date_to) qs.set("date_to", params.date_to);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<Appointment[]>(`/api/admin/appointments${suffix}`, {}, token);
  },

  adminAppointment: (token: string, id: number) =>
    request<Appointment>(`/api/admin/appointments/${id}`, {}, token),

  adminAppointmentDetails: (token: string, id: number) =>
    request<AppointmentDetails>(`/api/admin/appointments/${id}/details`, {}, token),

  adminUpdateAppointmentStatus: (
    token: string,
    id: number,
    status: string,
    notes?: string
  ) =>
    request<Appointment>(
      `/api/admin/appointments/${id}/status`,
      { method: "PATCH", body: JSON.stringify({ status, notes }) },
      token
    ),

  adminUpdateBranch: (token: string, id: number, payload: Partial<Branch>) =>
    request<Branch>(
      `/api/admin/branches/${id}`,
      { method: "PATCH", body: JSON.stringify(payload) },
      token
    ),

  adminBarbers: (token: string) => request<Barber[]>("/api/admin/barbers", {}, token),

  adminRemoveBarber: (token: string, id: number) =>
    request<void>(`/api/admin/barbers/${id}`, { method: "DELETE" }, token),

  adminCreateBarber: (token: string, payload: Record<string, unknown>) =>
    request<Barber>(
      "/api/admin/barbers",
      { method: "POST", body: JSON.stringify(payload) },
      token
    ),

  adminUpdateBarber: (
    token: string,
    id: number,
    payload: Record<string, unknown>
  ) =>
    request<Barber>(
      `/api/admin/barbers/${id}`,
      { method: "PATCH", body: JSON.stringify(payload) },
      token
    ),

  adminBarberTimeOff: (
    token: string,
    id: number,
    payload: { start_datetime: string; end_datetime: string; reason?: string }
  ) =>
    request(
      `/api/admin/barbers/${id}/time-off`,
      { method: "POST", body: JSON.stringify(payload) },
      token
    ),

  adminWorkingHours: (token: string, id: number) =>
    request<WorkingHour[]>(`/api/admin/barbers/${id}/working-hours`, {}, token),

  adminSetWorkingHours: (token: string, id: number, hours: WorkingHour[]) =>
    request<WorkingHour[]>(
      `/api/admin/barbers/${id}/working-hours`,
      { method: "PUT", body: JSON.stringify({ hours }) },
      token
    ),

  adminCreateService: (token: string, payload: Record<string, unknown>) =>
    request<Service>(
      "/api/admin/services",
      { method: "POST", body: JSON.stringify(payload) },
      token
    ),

  adminUploadServiceImage: (token: string, id: number, file: File) => {
    const body = new FormData();
    body.append("file", file);
    return request<Service>(`/api/admin/services/${id}/image`, { method: "POST", body }, token);
  },

  adminUpdateService: (
    token: string,
    id: number,
    payload: Record<string, unknown>
  ) =>
    request<Service>(
      `/api/admin/services/${id}`,
      { method: "PATCH", body: JSON.stringify(payload) },
      token
    ),

  adminNotifications: (token: string, statusFilter?: string) => {
    const suffix = statusFilter ? `?status_filter=${statusFilter}` : "";
    return request<NotificationRow[]>(
      `/api/admin/notifications${suffix}`,
      {},
      token
    );
  },
};

export { ApiError };
