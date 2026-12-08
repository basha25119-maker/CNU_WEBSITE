export interface Branch {
  id: number;
  name: string;
  address_line1: string;
  address_line2?: string | null;
  city: string;
  postcode: string;
  phone?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  image_url: string | null;
  is_active: boolean;
}

export type ServiceCategory =
  | "SPECIAL_PACKAGE"
  | "HAIRCUT"
  | "BEARD_SHAVE"
  | "COLOUR"
  | "FACIAL"
  | "KIDS"
  | "MASSAGE"
  | "OAP"
  | "OUTDOOR";

export type ServiceAudience = "MEN" | "KIDS" | "OAP" | "ALL";

export interface Service {
  id: number;
  category: ServiceCategory;
  audience: ServiceAudience;
  name: string;
  description?: string | null;
  duration_minutes: number;
  price?: number | null;
  price_type: "FIXED" | "ASK_IN_SHOP";
  image_url: string | null;
  is_active: boolean;
}

export interface Barber {
  id: number;
  branch_id: number;
  first_name: string;
  last_name: string;
  email?: string | null;
  phone?: string | null;
  bio?: string | null;
  image_url: string | null;
  is_active: boolean;
}

export interface AvailabilitySlot {
  start: string;
  end: string;
  available: boolean;
}

export interface Availability {
  date: string;
  barber_id: number | null;
  service_id: number;
  duration_minutes: number;
  slots: AvailabilitySlot[];
}

export interface CustomerInput {
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
}

export interface AppointmentCreate {
  branch_id: number;
  barber_id?: number | null;
  service_id: number;
  start_datetime: string;
  customer: CustomerInput;
  customer_notes?: string;
}

export type AppointmentStatus =
  | "BOOKED"
  | "CONFIRMED"
  | "COMPLETED"
  | "CANCELLED"
  | "NO_SHOW";

export interface Appointment {
  id: number;
  booking_reference: string;
  customer_id: number;
  barber_id: number;
  service_id: number;
  branch_id: number;
  start_datetime: string;
  end_datetime: string;
  status: AppointmentStatus;
  customer_notes?: string | null;
  created_at: string;
}

export interface ApiErrorShape {
  error: { code: string; message: string };
}

export class ApiError extends Error {
  code: string;
  status: number;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export interface AdminInfo {
  id: number;
  name: string;
  email: string;
}

export interface AdminLoginResponse {
  access_token: string;
  token_type: string;
  admin: AdminInfo;
}

export interface NotificationRow {
  id: number;
  appointment_id: number | null;
  customer_id: number | null;
  type: string;
  channel: string;
  recipient: string;
  subject?: string | null;
  message: string;
  status: string;
  sent_at: string | null;
  created_at: string;
}

export interface WorkingHour {
  id?: number;
  barber_id?: number;
  day_of_week: number; // 0 = Sunday ... 6 = Saturday
  start_time: string;
  end_time: string;
  is_available: boolean;
}

export interface AppointmentDetails {
  id: number;
  booking_reference: string;
  status: AppointmentStatus;
  start_datetime: string;
  end_datetime: string;
  customer_notes: string | null;
  created_at: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  service_name: string;
  price: number | null;
  price_type: "FIXED" | "ASK_IN_SHOP";
  duration_minutes: number;
  barber_name: string;
  branch_name: string;
  emails: { type: string; status: string }[];
}
