"use server";

import { redirect } from "next/navigation";
import type { Route } from "next";

import { requireOwnerApi } from "@/lib/auth/dal";
import { fail, guard, ok, type ActionResult } from "@/lib/actions/kit";
import { composeEventInput, MAX_REMINDER_MINUTES } from "@/lib/calendar/compose";
import { dayEndIso, dayStartIso } from "@/lib/data/calendar";
import { createOwned, deleteOwned, requireOwned, updateOwned } from "@/lib/data/firestore";
import { CACHE_TAGS, invalidate } from "@/lib/data/tags";
import { type EventInput } from "@/lib/validation/entities";
import { dateKey, formatTime, zonedTimeToIso } from "@/lib/utils";
import { COLLECTIONS, type CalendarEvent } from "@/types/models";
import {
  addDaysKey,
  diffDaysKey,
  endDayKeyOf,
  isDayKey,
  startDayKeyOf,
  type EventFormState,
} from "@/components/calendar/model";

function eventPayload(input: EventInput): Record<string, unknown> {
  return {
    title: input.title,
    description: input.description,
    startAt: input.startAt,
    endAt: input.endAt,
    allDay: input.allDay,
    categoryId: input.categoryId ?? null,
    projectId: input.projectId ?? null,
    taskId: input.taskId ?? null,
    location: input.location,
    reminderMinutes: input.reminderMinutes ?? null,
  };
}

/**
 * Creates the event, invalidates the cached reads, then sends the owner to
 * the detail page. `redirect()` throws, so it sits outside `guard()` — the
 * mutation and cache bump happen before it, never after.
 */
export async function createEvent(
  _previous: EventFormState,
  formData: FormData,
): Promise<EventFormState> {
  const composed = composeEventInput(formData);
  if (!composed.ok) return composed.state;

  const result = await guard(async () => {
    const owner = await requireOwnerApi();
    const id = await createOwned(COLLECTIONS.events, owner.uid, eventPayload(composed.input));
    return ok({ id });
  });

  if (!result.ok) {
    return { error: result.error, ...(result.fieldErrors ? { fieldErrors: result.fieldErrors } : {}) };
  }

  invalidate(CACHE_TAGS.events, CACHE_TAGS.overview);
  redirect(`/dashboard/calendar/${result.data.id}` as Route);
}

export async function updateEvent(
  eventId: string,
  formData: FormData,
): Promise<ActionResult<undefined>> {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const composed = composeEventInput(formData);
    if (!composed.ok) {
      return fail(composed.state?.error ?? "Some fields need attention.", composed.state?.fieldErrors);
    }
    await requireOwned(COLLECTIONS.events, eventId, owner.uid);
    await updateOwned(COLLECTIONS.events, eventId, owner.uid, eventPayload(composed.input));
    invalidate(CACHE_TAGS.events, CACHE_TAGS.overview);
    return ok();
  });
}

export async function deleteEvent(eventId: string): Promise<ActionResult<undefined>> {
  return guard(async () => {
    const owner = await requireOwnerApi();
    await deleteOwned(COLLECTIONS.events, eventId, owner.uid);
    invalidate(CACHE_TAGS.events, CACHE_TAGS.overview);
    return ok();
  });
}

/**
 * Reschedules an event onto another day, keeping its Asia/Manila wall-clock
 * start time. `targetDayIso` is the destination *day* — a `YYYY-MM-DD` day
 * key, or any ISO instant read back through the owner's zone. This is also
 * the keyboard-accessible path behind the detail page's date input.
 */
export async function moveEvent(
  eventId: string,
  targetDayIso: string,
): Promise<ActionResult<undefined>> {
  return guard(async () => {
    const owner = await requireOwnerApi();

    let targetKey = "";
    if (isDayKey(targetDayIso)) {
      targetKey = targetDayIso;
    } else if (Number.isFinite(Date.parse(targetDayIso))) {
      targetKey = dateKey(new Date(Date.parse(targetDayIso)).toISOString());
    }
    if (!isDayKey(targetKey)) {
      return fail("The destination day is not readable.", {
        targetDay: ["Expected a date like 2026-03-05."],
      });
    }

    const event = await requireOwned<CalendarEvent>(COLLECTIONS.events, eventId, owner.uid);
    const oldStartMs = Date.parse(event.startAt);
    const oldEndMs = Date.parse(event.endAt);
    if (!Number.isFinite(oldStartMs) || !Number.isFinite(oldEndMs) || oldEndMs <= oldStartMs) {
      return fail("This event has inconsistent times. Open it and save a valid range first.");
    }

    const startKey = startDayKeyOf(event);
    if (startKey === targetKey) return ok();
    const delta = diffDaysKey(startKey, targetKey);

    const patch = event.allDay
      ? {
          startAt: dayStartIso(targetKey),
          endAt: dayEndIso(addDaysKey(endDayKeyOf(event), delta)),
        }
      : (() => {
          // Manila has no DST, so wall time + fixed duration lands exactly.
          const startAt = zonedTimeToIso(targetKey, formatTime(event.startAt));
          const endAt = new Date(Date.parse(startAt) + (oldEndMs - oldStartMs)).toISOString();
          return { startAt, endAt };
        })();

    await updateOwned(COLLECTIONS.events, eventId, owner.uid, patch);
    invalidate(CACHE_TAGS.events, CACHE_TAGS.overview);
    return ok();
  });
}

/**
 * Stores the reminder lead time (or clears it). There is no worker, cron or
 * push service in this app: the number only drives the in-app "due soon"
 * highlight, and it is described that way everywhere it surfaces.
 */
export async function setReminderMinutes(
  eventId: string,
  minutes: number | null,
): Promise<ActionResult<undefined>> {
  return guard(async () => {
    if (minutes !== null && (!Number.isInteger(minutes) || minutes < 0 || minutes > MAX_REMINDER_MINUTES)) {
      return fail(`Reminders are whole minutes from 0 to ${MAX_REMINDER_MINUTES}.`);
    }
    const owner = await requireOwnerApi();
    await requireOwned(COLLECTIONS.events, eventId, owner.uid);
    await updateOwned(COLLECTIONS.events, eventId, owner.uid, { reminderMinutes: minutes });
    invalidate(CACHE_TAGS.events, CACHE_TAGS.overview);
    return ok();
  });
}
