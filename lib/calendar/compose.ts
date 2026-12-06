import { bool, raw, str, zodIssues } from "@/lib/actions/kit";
import { dayEndIso, dayStartIso } from "@/lib/data/calendar";
import { zonedTimeToIso } from "@/lib/utils";
import { eventInputSchema, type EventInput } from "@/lib/validation/entities";
import { isDayKey, isTimeValue, type EventFormState } from "@/components/calendar/model";

export const MAX_REMINDER_MINUTES = 43_200;
const DEFAULT_DURATION_MS = 60 * 60 * 1000;

export type ComposedInput = { ok: true; input: EventInput } | { ok: false; state: EventFormState };

/**
 * The form posts date + time components because `datetime-local` values are
 * the browser's; they are composed into Manila-anchored UTC instants here,
 * so "9am" means 9am in Asia/Manila no matter where the server runs.
 *
 * Lives outside the `"use server"` module so the composition can be tested as
 * the pure function it is.
 */
export function composeEventInput(formData: FormData): ComposedInput {
  const startDate = str(formData, "startDate");
  if (!isDayKey(startDate)) {
    return {
      ok: false,
      state: {
        error: "Pick a valid start date.",
        fieldErrors: { startDate: ["Use a real date, e.g. 2026-03-05."] },
      },
    };
  }

  const allDay = bool(formData, "allDay");
  const startTime = str(formData, "startTime");
  const endDate = str(formData, "endDate") || startDate;
  const endTime = str(formData, "endTime");

  if (!isDayKey(endDate)) {
    return {
      ok: false,
      state: {
        error: "Pick a valid end date.",
        fieldErrors: { endDate: ["Use a real date, e.g. 2026-03-05."] },
      },
    };
  }
  if (!allDay && !startTime) {
    return { ok: false, state: { error: "Add a start time, or mark the event all-day.", fieldErrors: { startTime: ["Required for timed events."] } } };
  }
  if (startTime && !isTimeValue(startTime)) {
    return { ok: false, state: { error: "Start time is not a clock time.", fieldErrors: { startTime: ["Use HH:mm."] } } };
  }
  if (endTime && !isTimeValue(endTime)) {
    return { ok: false, state: { error: "End time is not a clock time.", fieldErrors: { endTime: ["Use HH:mm."] } } };
  }

  const startAt = allDay ? dayStartIso(startDate) : zonedTimeToIso(startDate, startTime);
  const endAt = allDay
    ? dayEndIso(endDate)
    : endTime
      ? zonedTimeToIso(endDate, endTime)
      : new Date(Date.parse(startAt) + DEFAULT_DURATION_MS).toISOString();

  const reminder = parseReminderChoice(formData);
  if ("state" in reminder) return { ok: false, state: reminder.state };

  const parsed = eventInputSchema.safeParse({
    title: str(formData, "title"),
    description: raw(formData, "description"),
    startAt,
    endAt,
    allDay,
    categoryId: str(formData, "categoryId"),
    projectId: str(formData, "projectId"),
    taskId: str(formData, "taskId"),
    location: str(formData, "location"),
    reminderMinutes: reminder.value,
  });

  if (!parsed.success) {
    const issues = { ...zodIssues(parsed.error) };
    // The form posts date + time components; point schema complaints at the
    // field group the owner actually sees.
    if (issues.startAt) {
      issues.startDate = issues.startAt;
      delete issues.startAt;
    }
    if (issues.endAt) {
      issues.endDate = issues.endAt;
      delete issues.endAt;
    }
    const first = parsed.error.issues[0];
    return {
      ok: false,
      state: {
        error: first ? `${String(first.path[0] ?? "form")}: ${first.message}` : "Some fields need attention.",
        fieldErrors: issues,
      },
    };
  }

  const input = parsed.data;
  const startMs = Date.parse(input.startAt);
  const endMs = Date.parse(input.endAt);
  // Reject an inverted range with a field error — never silently swap it.
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return {
      ok: false,
      state: {
        error: "The event must end after it starts.",
        fieldErrors: { endDate: ["The end must come after the start."] },
      },
    };
  }

  return { ok: true, input };
}

export function parseReminderChoice(
  formData: FormData,
): { value: number | null } | { state: EventFormState } {
  const choice = str(formData, "reminderChoice");
  if (!choice) return { value: null };

  if (choice === "custom") {
    const entered = str(formData, "reminderCustom");
    const minutes = Number(entered);
    if (!entered || !Number.isInteger(minutes) || minutes < 0 || minutes > MAX_REMINDER_MINUTES) {
      return {
        state: {
          error: "Custom reminders are whole minutes from 0 to 43200.",
          fieldErrors: { reminderCustom: ["Enter whole minutes between 0 and 43200."] },
        },
      };
    }
    return { value: minutes };
  }

  const minutes = Number(choice);
  if (!Number.isInteger(minutes) || minutes < 0 || minutes > MAX_REMINDER_MINUTES) {
    return { state: { error: "That reminder lead time is not on the list.", fieldErrors: { reminderChoice: ["Pick one of the listed choices."] } } };
  }
  return { value: minutes };
}
