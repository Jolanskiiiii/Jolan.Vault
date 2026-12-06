/**
 * Shared calendar math for JOLAN.VAULT. Deliberately NOT `server-only`: the
 * month grid, keyboard navigation and range labels must compute identically
 * in server and client bundles.
 *
 * Two rules keep that honest:
 * - A "day" here is always an Asia/Manila calendar label — never a
 *   local-machine Date. Day keys are `YYYY-MM-DD` strings, and arithmetic
 *   runs through UTC-midnight proxy dates so no host timezone can shift
 *   them (the server is UTC, the owner is UTC+8).
 * - Instants keep using the `dateKey` / `formatTime` helpers from
 *   lib/utils, which are themselves pinned to Asia/Manila.
 */
import { dateKey, formatTime, MONTHS } from "@/lib/utils";
import type { CalendarEvent } from "@/types/models";

export const CALENDAR_VIEWS = ["month", "week", "day"] as const;
export type CalendarView = (typeof CALENDAR_VIEWS)[number];

export function isCalendarView(value: unknown): value is CalendarView {
  return typeof value === "string" && (CALENDAR_VIEWS as readonly string[]).includes(value);
}

/** The grid starts on Monday; index 0 is Monday. */
export const WEEKDAYS_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
export const WEEKDAYS_LONG = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

const MONTHS_SHORT = MONTHS.map((month) => month.slice(0, 3));

const DAY_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;

export function isDayKey(value: unknown): value is string {
  if (typeof value !== "string" || !DAY_KEY_RE.test(value)) return false;
  // Shape alone admits 2026-13-40, and every date computation downstream throws
  // on it. `isTimeValue` bounds its parts the same way, for the same reason.
  const [year = 0, month = 1, day = 1] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

export function isTimeValue(value: string): boolean {
  return TIME_RE.test(value) && Number(value.slice(0, 2)) < 24 && Number(value.slice(3, 5)) < 60;
}

/** A calendar date read as a UTC-midnight proxy; never render it in another zone. */
export function parseDayKey(key: string): Date {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

export function toDayKey(date: Date): string {
  const year = String(date.getUTCFullYear()).padStart(4, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function weekdayIndex(date: Date): number {
  return (date.getUTCDay() + 6) % 7;
}

export function addDaysKey(key: string, delta: number): string {
  const date = parseDayKey(key);
  date.setUTCDate(date.getUTCDate() + delta);
  return toDayKey(date);
}

export function diffDaysKey(from: string, to: string): number {
  return Math.round((parseDayKey(to).getTime() - parseDayKey(from).getTime()) / 86_400_000);
}

export function addMonthsKey(key: string, delta: number): string {
  const date = parseDayKey(key);
  const shifted = date.getUTCMonth() + delta;
  const year = date.getUTCFullYear() + Math.floor(shifted / 12);
  const month = ((shifted % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return toDayKey(new Date(Date.UTC(year, month, Math.min(date.getUTCDate(), lastDay))));
}

export function startOfWeekKey(key: string): string {
  const date = parseDayKey(key);
  date.setUTCDate(date.getUTCDate() - weekdayIndex(date));
  return toDayKey(date);
}

export function endOfWeekKey(key: string): string {
  return addDaysKey(startOfWeekKey(key), 6);
}

export function startOfMonthKey(key: string): string {
  const date = parseDayKey(key);
  return toDayKey(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1)));
}

export function endOfMonthKey(key: string): string {
  const date = parseDayKey(key);
  return toDayKey(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)));
}

export type GridCell = {
  dayKey: string;
  dayNumber: number;
  /** 0 = Monday … 6 = Sunday, matching WEEKDAYS_SHORT. */
  weekday: number;
  inMonth: boolean;
};

function cellFor(dayKey: string, inMonth: boolean): GridCell {
  return { dayKey, dayNumber: parseDayKey(dayKey).getUTCDate(), weekday: weekdayIndex(parseDayKey(dayKey)), inMonth };
}

/**
 * The exact cells a month view renders, leading and trailing days of the
 * neighbouring weeks included, so the grid always starts on a Monday and ends
 * on a Sunday (5 or 6 rows).
 */
export function buildMonthCells(anchorKey: string): GridCell[] {
  const anchorMonth = parseDayKey(anchorKey).getUTCMonth();
  const gridStart = startOfWeekKey(startOfMonthKey(anchorKey));
  const gridEnd = endOfWeekKey(endOfMonthKey(anchorKey));
  const cells: GridCell[] = [];
  for (let cursor = gridStart; diffDaysKey(cursor, gridEnd) >= 0; cursor = addDaysKey(cursor, 1)) {
    cells.push(cellFor(cursor, parseDayKey(cursor).getUTCMonth() === anchorMonth));
  }
  return cells;
}

export function buildWeekCells(anchorKey: string): GridCell[] {
  const start = startOfWeekKey(anchorKey);
  return Array.from({ length: 7 }, (_, index) => cellFor(addDaysKey(start, index), true));
}

export function buildDayCells(anchorKey: string): GridCell[] {
  return [cellFor(anchorKey, true)];
}

export function cellsFor(view: CalendarView, anchorKey: string): GridCell[] {
  if (view === "week") return buildWeekCells(anchorKey);
  if (view === "day") return buildDayCells(anchorKey);
  return buildMonthCells(anchorKey);
}

export function shiftAnchor(view: CalendarView, anchorKey: string, delta: number): string {
  if (view === "month") return addMonthsKey(anchorKey, delta);
  if (view === "week") return addDaysKey(anchorKey, delta * 7);
  return addDaysKey(anchorKey, delta);
}

export function fullDayLabel(key: string): string {
  const date = parseDayKey(key);
  return `${WEEKDAYS_LONG[weekdayIndex(date)]}, ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

export function shortDayLabel(key: string): string {
  const date = parseDayKey(key);
  return `${date.getUTCDate()} ${MONTHS_SHORT[date.getUTCMonth()]}`;
}

export function viewLabel(view: CalendarView, anchorKey: string): string {
  if (view === "day") return fullDayLabel(anchorKey);
  if (view === "week") {
    const start = parseDayKey(startOfWeekKey(anchorKey));
    const end = parseDayKey(endOfWeekKey(anchorKey));
    if (start.getUTCFullYear() !== end.getUTCFullYear()) {
      return `${start.getUTCDate()} ${MONTHS_SHORT[start.getUTCMonth()]} ${start.getUTCFullYear()} – ${end.getUTCDate()} ${MONTHS_SHORT[end.getUTCMonth()]} ${end.getUTCFullYear()}`;
    }
    if (start.getUTCMonth() === end.getUTCMonth()) {
      return `${start.getUTCDate()}–${end.getUTCDate()} ${MONTHS[start.getUTCMonth()]} ${start.getUTCFullYear()}`;
    }
    return `${start.getUTCDate()} ${MONTHS_SHORT[start.getUTCMonth()]} – ${end.getUTCDate()} ${MONTHS_SHORT[end.getUTCMonth()]} ${start.getUTCFullYear()}`;
  }
  const date = parseDayKey(anchorKey);
  return `${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

/* ------------------------------------------------------------------ */
/* Event placement on Manila day keys                                  */
/* ------------------------------------------------------------------ */

export function startDayKeyOf(event: Pick<CalendarEvent, "startAt">): string {
  return dateKey(event.startAt);
}

/**
 * `endAt` is exclusive for day assignment: an event that ends exactly at
 * midnight belongs to the day before, so the span is measured one
 * millisecond back.
 */
export function endDayKeyOf(event: Pick<CalendarEvent, "endAt">): string {
  const ms = Date.parse(event.endAt);
  if (Number.isNaN(ms)) return dateKey(event.endAt);
  return dateKey(new Date(ms - 1).toISOString());
}

export function spansMultipleDays(event: Pick<CalendarEvent, "startAt" | "endAt">): boolean {
  return startDayKeyOf(event) !== endDayKeyOf(event);
}

/** Rendered as a spanning band rather than a timed block. */
export function isDayBandEvent(event: Pick<CalendarEvent, "allDay" | "startAt" | "endAt">): boolean {
  return event.allDay || spansMultipleDays(event);
}

export function occursOnDay(event: CalendarEvent, dayKey: string): boolean {
  return dayKey >= startDayKeyOf(event) && dayKey <= endDayKeyOf(event);
}

/* ------------------------------------------------------------------ */
/* Form plumbing shared by server and client                           */
/* ------------------------------------------------------------------ */

export type EventFormState = {
  ok?: boolean;
  error?: string;
  fieldErrors?: Record<string, string[]>;
} | null;

export type EventFormValues = {
  title: string;
  description: string;
  allDay: boolean;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  location: string;
  categoryId: string;
  projectId: string;
  taskId: string;
  reminderChoice: string;
  reminderCustom: string;
};

export const REMINDER_PRESET_VALUES = ["", "5", "15", "30", "60", "1440"] as const;

export const REMINDER_CHOICES: Array<{ value: string; label: string }> = [
  { value: "", label: "No reminder" },
  { value: "5", label: "5 minutes before" },
  { value: "15", label: "15 minutes before" },
  { value: "30", label: "30 minutes before" },
  { value: "60", label: "1 hour before" },
  { value: "1440", label: "1 day before" },
  { value: "custom", label: "Custom lead time…" },
];

export function makeDefaultEventValues(dayKey: string): EventFormValues {
  return {
    title: "",
    description: "",
    allDay: false,
    startDate: dayKey,
    startTime: "09:00",
    endDate: dayKey,
    endTime: "10:00",
    location: "",
    categoryId: "",
    projectId: "",
    taskId: "",
    reminderChoice: "",
    reminderCustom: "",
  };
}

/**
 * Round-trips stored instants back into Manila wall-clock form fields. An
 * event ending exactly at midnight keeps the *next* day with a 00:00 end so
 * the instant survives the edit without swapping anything.
 */
export function eventToFormValues(event: CalendarEvent): EventFormValues {
  const endsAtMidnight = !event.allDay && formatTime(event.endAt) === "00:00";
  const minutes = event.reminderMinutes;
  const preset = minutes == null ? "" : String(minutes);
  const isPreset = (REMINDER_PRESET_VALUES as readonly string[]).includes(preset);
  return {
    title: event.title,
    description: event.description,
    allDay: event.allDay,
    startDate: startDayKeyOf(event),
    startTime: formatTime(event.startAt),
    endDate: endsAtMidnight ? dateKey(event.endAt) : endDayKeyOf(event),
    endTime: formatTime(event.endAt),
    location: event.location ?? "",
    categoryId: event.categoryId ?? "",
    projectId: event.projectId ?? "",
    taskId: event.taskId ?? "",
    reminderChoice: minutes == null ? "" : isPreset ? preset : "custom",
    reminderCustom: minutes == null ? "" : String(minutes),
  };
}

export function reminderLeadLabel(minutes: number): string {
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} before`;
  if (minutes < 1_440) {
    const hours = minutes / 60;
    return `${trimNumber(hours)} hour${hours === 1 ? "" : "s"} before`;
  }
  const days = minutes / 1_440;
  return `${trimNumber(days)} day${days === 1 ? "" : "s"} before`;
}

function trimNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

/** Manila wall-clock minutes since midnight, for the day timetable. */
export function minutesFromWallClock(iso: string): number {
  const [hours, minutes] = formatTime(iso).split(":").map(Number);
  return (hours || 0) * 60 + (minutes || 0);
}

export type Option = { value: string; label: string };
