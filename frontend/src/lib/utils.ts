import { ServiceAudience, ServiceCategory } from "./types";

export function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

export const CATEGORY_LABELS: Record<ServiceCategory, string> = {
  SPECIAL_PACKAGE: "Signature Packages",
  HAIRCUT: "Haircuts",
  BEARD_SHAVE: "Beard & Shave",
  COLOUR: "Colour",
  FACIAL: "Facial",
  KIDS: "Kids",
  MASSAGE: "Massage",
  OAP: "Senior",
  OUTDOOR: "Outdoor Grooming",
};

export const AUDIENCE_LABELS: Record<ServiceAudience, string> = {
  MEN: "Men",
  KIDS: "Kids",
  OAP: "Seniors",
  ALL: "Everyone",
};

export function formatPrice(price: number | null | undefined, priceType: string): string {
  if (priceType === "ASK_IN_SHOP" || price == null) return "Ask in shop";
  return `£${price.toFixed(2)}`;
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} hr` : `${h} hr ${m} min`;
}

export function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function formatSlotTime(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(":");
  let h = parseInt(hStr, 10);
  const suffix = h >= 12 ? "pm" : "am";
  h = h % 12 === 0 ? 12 : h % 12;
  return `${h}:${mStr}${suffix}`;
}

export function formatFriendlyDate(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

export function googleDirectionsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}

export function fullName(first: string, last: string): string {
  return `${first} ${last}`.trim();
}

export function getMonthMatrix(year: number, month: number): (Date | null)[][] {
  const first = new Date(year, month, 1);
  const startOffset = first.getDay(); // 0 = Sunday
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells: (Date | null)[] = [];
  for (let i = 0; i < startOffset; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month, d));
  while (cells.length % 7 !== 0) cells.push(null);

  const weeks: (Date | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

export function isPastDay(d: Date): boolean {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const compare = new Date(d);
  compare.setHours(0, 0, 0, 0);
  return compare.getTime() < today.getTime();
}

export function iconForCategory(
  category: ServiceCategory
): "scissors" | "razor" | "comb" | "pin" | "chair" {
  switch (category) {
    case "BEARD_SHAVE":
      return "razor";
    case "COLOUR":
    case "FACIAL":
      return "comb";
    case "OUTDOOR":
      return "pin";
    case "MASSAGE":
    case "OAP":
    case "KIDS":
      return "chair";
    default:
      return "scissors";
  }
}
