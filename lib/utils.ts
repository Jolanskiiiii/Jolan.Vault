import { formatDistanceToNowStrict } from "date-fns";
import { formatInTimeZone, fromZonedTime, toZonedTime } from "date-fns-tz";
import { TIME_ZONE } from "@/lib/env";

export const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

/**
 * Wall-clock input in the owner's zone, stored as a UTC instant. Doing the
 * conversion here keeps every "at 9am" the owner typed mean the same thing
 * regardless of where the server runs.
 */
export function zonedTimeToIso(date: string, time: string | null | undefined): string {
  if (!time) return fromZonedTime(`${date}T00:00:00`, TIME_ZONE).toISOString();
  return fromZonedTime(`${date}T${time}:00`, TIME_ZONE).toISOString();
}

/**
 * Reads are stored as UTC instants and shown as Asia/Manila wall-clock text, so
 * the numbers never depend on the timezone of whatever machine renders them.
 */
/**
 * The owner's "today", as UTC instants. Vercel runs in UTC, so a plain
 * `startOfDay(new Date())` would flip the date eight hours early for Manila.
 */
export function zonedDayBounds(offsetDays = 0): {
  key: string;
  startIso: string;
  endIso: string;
} {
  const wall = toZonedTime(new Date(), TIME_ZONE);
  const day = new Date(wall.getFullYear(), wall.getMonth(), wall.getDate() + offsetDays);
  const start = fromZonedTime(day, TIME_ZONE);
  return {
    key: formatInTimeZone(start, TIME_ZONE, "yyyy-MM-dd"),
    startIso: start.toISOString(),
    endIso: fromZonedTime(
      new Date(day.getFullYear(), day.getMonth(), day.getDate(), 23, 59, 59, 999),
      TIME_ZONE,
    ).toISOString(),
  };
}

export function formatDate(iso: string | null | undefined, pattern = "d MMM yyyy"): string {
  if (!iso) return "—";
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "—" : formatInTimeZone(date, TIME_ZONE, pattern);
}

export function formatDateTime(iso: string | null | undefined): string {
  return formatDate(iso, "d MMM yyyy · HH:mm");
}

export function formatTime(iso: string | null | undefined): string {
  return formatDate(iso, "HH:mm");
}

export function dateKey(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : formatInTimeZone(date, TIME_ZONE, "yyyy-MM-dd");
}

export function relativeTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return `${formatDistanceToNowStrict(date)} ago`;
}

export function formatBytes(bytes: number | null | undefined): string {
  const value = Number(bytes ?? 0);
  if (!Number.isFinite(value) || value <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const exponent = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1);
  const scaled = value / 1024 ** exponent;
  const text =
    scaled >= 10 || Number.isInteger(scaled)
      ? String(Math.round(scaled))
      : scaled.toFixed(1);
  return `${text} ${units[exponent]}`;
}

export function percent(part: number, total: number): number {
  if (!total) return 0;
  return Math.min(100, Math.max(0, Math.round((part / total) * 100)));
}

export function initials(name: string | null | undefined, fallback = "JV"): string {
  const trimmed = (name ?? "").trim();
  if (!trimmed) return fallback;
  const parts = trimmed.split(/\s+/);
  const first = parts[0]?.[0] ?? "";
  const second = parts.length > 1 ? (parts.at(-1) ?? "")[0] : trimmed[1] ?? "";
  return `${first}${second}`.toUpperCase();
}

const SLUG_STRIP = /[^\p{L}\p{N}]+/gu;

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(SLUG_STRIP, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

/** Keeps a server-generated slug stable when the owner has not typed one. */
export function ensureSlug(candidate: string, fallback: string): string {
  const value = slugify(candidate || fallback);
  return value || slugify(fallback) || "untitled";
}

export function parseTags(input: unknown): string[] {
  const raw = Array.isArray(input) ? input : String(input ?? "").split(",");
  const seen = new Set<string>();
  for (const entry of raw) {
    const tag = String(entry).trim().toLowerCase();
    if (tag) seen.add(tag.slice(0, 32));
  }
  return [...seen].slice(0, 24);
}

export function toNumber(value: unknown, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function truncate(value: string, length = 160): string {
  if (value.length <= length) return value;
  return `${value.slice(0, length).trimEnd()}…`;
}

/** Strips tags before a preview so stored HTML never reaches the client raw. */
export function plainText(html: string, length = 160): string {
  return truncate(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, "")
      .replace(/<[^>]+>/g, " ")
      .replace(/&[a-z#0-9]+;/gi, " ")
      .replace(/\s+/g, " ")
      .trim(),
    length,
  );
}

export function isExternalUrl(url: string): boolean {
  return /^https?:\/\//i.test(url);
}
