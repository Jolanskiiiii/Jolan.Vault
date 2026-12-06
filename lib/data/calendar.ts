import "server-only";

import { fromZonedTime } from "date-fns-tz";

import { TIME_ZONE } from "@/lib/env";
import { listOwned } from "@/lib/data/firestore";
import { zonedDayBounds } from "@/lib/utils";
import { COLLECTIONS, type CalendarEvent } from "@/types/models";
import {
  cellsFor,
  endDayKeyOf,
  startDayKeyOf,
  type CalendarView,
  type GridCell,
} from "@/components/calendar/model";

// The grid builders are pure day-key math shared with the client components;
// they are surfaced here as well so data-layer consumers get window cells and
// events from one import.
export {
  buildDayCells,
  buildMonthCells,
  buildWeekCells,
  cellsFor,
  type CalendarView,
  type GridCell,
} from "@/components/calendar/model";

/** Manila day bounds as UTC instants, for any day key (not just offsets from now). */
export function dayStartIso(dayKey: string): string {
  return fromZonedTime(`${dayKey}T00:00:00`, TIME_ZONE).toISOString();
}

export function dayEndIso(dayKey: string): string {
  return fromZonedTime(`${dayKey}T23:59:59.999`, TIME_ZONE).toISOString();
}

/**
 * Events overlapping `[startIso, endIso]`.
 *
 * Firestore allows one inequality field per query, so the supported shape is
 * `ownerId ==` plus a single range on `startAt`. That range scan is blind to
 * multi-day events that *began* before the window, so a second bounded query
 * walks backwards from the window edge and keeps only the straddlers whose
 * `endAt` reaches into it. Both queries stay within the same one-inequality
 * shape; neither needs a composite index beyond the single `startAt` ones.
 */
export async function listOverlappingEvents(
  ownerId: string,
  startIso: string,
  endIso: string,
): Promise<CalendarEvent[]> {
  const justBeforeStart = new Date(Date.parse(startIso) - 1).toISOString();

  const [inWindow, carried] = await Promise.all([
    listOwned<CalendarEvent>(COLLECTIONS.events, ownerId, {
      where: [
        ["startAt", ">=", startIso],
        ["startAt", "<=", endIso],
      ],
      orderBy: "startAt",
      limit: 200,
    }),
    listOwned<CalendarEvent>(COLLECTIONS.events, ownerId, {
      where: [["startAt", "<=", justBeforeStart]],
      orderBy: "startAt",
      descending: true,
      limit: 40,
    }),
  ]);

  const byId = new Map<string, CalendarEvent>();
  for (const event of inWindow.rows) byId.set(event.id, event);
  for (const event of carried.rows) {
    if (event.endAt >= startIso) byId.set(event.id, event);
  }

  return [...byId.values()].sort((a, b) => a.startAt.localeCompare(b.startAt));
}

/**
 * Places each event on every Manila day key it spans — all-day and multi-day
 * events therefore appear in every cell between their start and end day,
 * clamped to the visible window.
 */
export function groupEventsByDay(
  events: CalendarEvent[],
  cells: GridCell[],
): Record<string, CalendarEvent[]> {
  const grouped: Record<string, CalendarEvent[]> = {};
  for (const cell of cells) grouped[cell.dayKey] = [];

  for (const event of events) {
    const first = startDayKeyOf(event);
    const last = endDayKeyOf(event);
    for (const dayKey of Object.keys(grouped)) {
      if (dayKey >= first && dayKey <= last) grouped[dayKey].push(event);
    }
  }

  for (const dayKey of Object.keys(grouped)) {
    grouped[dayKey].sort(compareWithinDay);
  }
  return grouped;
}

function compareWithinDay(a: CalendarEvent, b: CalendarEvent): number {
  if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
  return a.startAt.localeCompare(b.startAt);
}

export async function listEventsForDay(ownerId: string, dayKey: string): Promise<CalendarEvent[]> {
  return listOverlappingEvents(ownerId, dayStartIso(dayKey), dayEndIso(dayKey));
}

/**
 * Events *starting* between Manila today and `horizonDays` out. Straddlers
 * that already began are intentionally excluded — this list answers "what is
 * coming up", and the grid answers "what is on".
 */
export async function listUpcomingEvents(
  ownerId: string,
  horizonDays = 14,
  limit = 10,
): Promise<CalendarEvent[]> {
  const start = zonedDayBounds(0).startIso;
  const horizon = zonedDayBounds(horizonDays).endIso;
  const page = await listOwned<CalendarEvent>(COLLECTIONS.events, ownerId, {
    where: [
      ["startAt", ">=", start],
      ["startAt", "<=", horizon],
    ],
    orderBy: "startAt",
    limit,
  });
  return page.rows;
}

/**
 * Ids whose stored reminder lead window is open right now: the window starts
 * `reminderMinutes` before the event and closes when the event ends. This is
 * a display affordance only — nothing is sent anywhere, there is no worker.
 */
export function reminderDueIds(events: CalendarEvent[], nowMs = Date.now()): string[] {
  const due: string[] = [];
  for (const event of events) {
    if (event.reminderMinutes == null) continue;
    const start = Date.parse(event.startAt);
    const end = Date.parse(event.endAt);
    if (Number.isNaN(start) || Number.isNaN(end)) continue;
    if (start - event.reminderMinutes * 60_000 <= nowMs && nowMs < end) due.push(event.id);
  }
  return due;
}

export type CalendarWindow = {
  cells: GridCell[];
  events: CalendarEvent[];
  grouped: Record<string, CalendarEvent[]>;
  dueIds: string[];
};

/** One read shape for every view: cells for the grid + everything overlapping it. */
export async function getCalendarWindow(
  ownerId: string,
  view: CalendarView,
  anchorKey: string,
): Promise<CalendarWindow> {
  const cells = cellsFor(view, anchorKey);
  const first = cells[0];
  const last = cells[cells.length - 1];
  const events = await listOverlappingEvents(
    ownerId,
    dayStartIso(first.dayKey),
    dayEndIso(last.dayKey),
  );
  return {
    cells,
    events,
    grouped: groupEventsByDay(events, cells),
    dueIds: reminderDueIds(events),
  };
}
