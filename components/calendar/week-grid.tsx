"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Route } from "next";
import type { CalendarEvent, Category } from "@/types/models";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/ui/toast";
import { moveEvent } from "@/lib/actions/calendar";
import { BandChip, EventBlock } from "@/components/calendar/event-chip";
import {
  addDaysKey,
  fullDayLabel,
  isDayBandEvent,
  minutesFromWallClock,
  shortDayLabel,
  WEEKDAYS_SHORT,
  type GridCell,
} from "@/components/calendar/model";

/** The timetable only draws 06:00–24:00; earlier items clamp to the top edge. */
const WINDOW_START_MIN = 6 * 60;
const WINDOW_END_MIN = 24 * 60;
const WINDOW_SPAN = WINDOW_END_MIN - WINDOW_START_MIN;

export function WeekGrid({
  days,
  grouped,
  todayKey,
  selectedKey,
  dueIds,
  categories,
  view,
}: {
  days: GridCell[];
  grouped: Record<string, CalendarEvent[]>;
  todayKey: string;
  selectedKey: string;
  dueIds: string[];
  categories: Category[];
  view: "week" | "day";
}) {
  const router = useRouter();
  const toast = useToast();
  const [isPending, startTransition] = useTransition();
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);
  const headerRefs = useRef(new Map<string, HTMLButtonElement>());
  const [activeKey, setActiveKey] = useState(selectedKey);

  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const dueSet = useMemo(() => new Set(dueIds), [dueIds]);
  const totalEvents = useMemo(
    () => new Set(days.flatMap((day) => (grouped[day.dayKey] ?? []).map((event) => event.id))).size,
    [days, grouped],
  );

  const columns = useMemo(
    () =>
      days.map((day) => {
        const events = grouped[day.dayKey] ?? [];
        const bands = events.filter(isDayBandEvent);
        const timed = layoutTimedBlocks(events.filter((event) => !isDayBandEvent(event)));
        return { day, bands, timed };
      }),
    [days, grouped],
  );

  const template = `3.5rem repeat(${days.length}, minmax(0, 1fr))`;
  const hourMarks: number[] = [];
  for (let hour = 6; hour < 24; hour += 1) hourMarks.push(hour);

  function openDay(dayKey: string) {
    router.push(`/dashboard/calendar?view=day&date=${dayKey}` as Route);
  }

  function selectDay(dayKey: string) {
    router.push(`/dashboard/calendar?view=${view}&date=${dayKey}` as Route);
  }

  function onHeaderKeyDown(event: React.KeyboardEvent, dayKey: string) {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      const next = addDaysKey(dayKey, event.key === "ArrowLeft" ? -1 : 1);
      if (headerRefs.current.has(next)) {
        setActiveKey(next);
        headerRefs.current.get(next)?.focus();
      }
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      openDay(dayKey);
    }
  }

  function handleDrop(dropped: React.DragEvent, dayKey: string) {
    dropped.preventDefault();
    setDragOverKey(null);
    const eventId = dropped.dataTransfer.getData("text/plain");
    if (!eventId) return;
    startTransition(async () => {
      const result = await moveEvent(eventId, dayKey);
      if (result.ok) {
        toast.notify("success", "Event rescheduled", `Moved to ${shortDayLabel(dayKey)} — the Manila wall-clock time was kept.`);
      } else {
        toast.notify("error", "Could not move that event", result.error);
      }
    });
  }

  return (
    <section aria-label={view === "week" ? "Week timetable" : "Day timetable"}>
      <div
        className={cn(
          "overflow-hidden rounded-md border border-border bg-surface",
          isPending && "opacity-90",
        )}
      >
        {/* Day headers */}
        <div className="grid border-b border-border" style={{ gridTemplateColumns: template }}>
          <div aria-hidden className="border-r border-border" />
          {days.map((day) => {
            const isToday = day.dayKey === todayKey;
            return (
              <button
                key={day.dayKey}
                ref={(node) => {
                  if (node) headerRefs.current.set(day.dayKey, node);
                  else headerRefs.current.delete(day.dayKey);
                }}
                type="button"
                tabIndex={activeKey === day.dayKey ? 0 : -1}
                aria-label={`${fullDayLabel(day.dayKey)}${isToday ? ", today" : ""} — open day view`}
                onFocus={() => setActiveKey(day.dayKey)}
                onClick={() => (view === "day" ? selectDay(day.dayKey) : openDay(day.dayKey))}
                onKeyDown={(event) => onHeaderKeyDown(event, day.dayKey)}
                className={cn(
                  "flex flex-col items-center gap-0.5 border-r border-border px-1 py-2 transition-colors duration-150 last:border-r-0 hover:bg-surface-hover",
                  "focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent",
                  day.dayKey === selectedKey && "bg-surface-elevated",
                )}
              >
                <span className="text-[11px] uppercase tracking-wider text-foreground-muted">
                  {WEEKDAYS_SHORT[day.weekday]}
                </span>
                <span
                  className={cn(
                    "font-display text-lg leading-none text-foreground",
                    isToday && "text-accent",
                  )}
                >
                  {day.dayNumber}
                </span>
                {isToday ? (
                  <span className="text-[10px] uppercase tracking-wide text-accent">today</span>
                ) : null}
              </button>
            );
          })}
        </div>

        {/* All-day / multi-day band row */}
        <div className="grid border-b border-border" style={{ gridTemplateColumns: template }}>
          <div className="flex items-center justify-end border-r border-border px-2 py-1.5 text-[10px] uppercase tracking-wide text-foreground-subtle">
            All day
          </div>
          {columns.map(({ day, bands }) => (
            <div
              key={day.dayKey}
              onDragOver={(event) => {
                event.preventDefault();
                setDragOverKey(day.dayKey);
              }}
              onDragLeave={() => setDragOverKey((current) => (current === day.dayKey ? null : current))}
              onDrop={(event) => handleDrop(event, day.dayKey)}
              className={cn(
                "flex min-h-9 flex-col gap-1 border-r border-border p-1.5 last:border-r-0",
                dragOverKey === day.dayKey && "bg-surface-hover",
              )}
            >
              {bands.map((event) => (
                <BandChip
                  key={event.id}
                  event={event}
                  dayKey={day.dayKey}
                  category={categoryById.get(event.categoryId ?? "")}
                  dueSoon={dueSet.has(event.id)}
                />
              ))}
            </div>
          ))}
        </div>

        {/* Timetable */}
        <div className="grid overflow-x-auto" style={{ gridTemplateColumns: template }}>
          <div className="relative border-r border-border" style={{ height: 828 }}>
            {hourMarks.map((hour) => (
              <div
                key={hour}
                className="absolute right-2 -translate-y-1/2 text-[10px] tabular-nums text-foreground-subtle"
                style={{ top: `${((hour * 60 - WINDOW_START_MIN) / WINDOW_SPAN) * 100}%` }}
              >
                {String(hour).padStart(2, "0")}:00
              </div>
            ))}
          </div>

          {columns.map(({ day, timed }) => (
            <div
              key={day.dayKey}
              role="group"
              aria-label={`${fullDayLabel(day.dayKey)}, ${timed.length} timed event${timed.length === 1 ? "" : "s"}`}
              onDragOver={(event) => {
                event.preventDefault();
                setDragOverKey(day.dayKey);
              }}
              onDragLeave={() => setDragOverKey((current) => (current === day.dayKey ? null : current))}
              onDrop={(event) => handleDrop(event, day.dayKey)}
              className={cn(
                "relative border-r border-border last:border-r-0",
                dragOverKey === day.dayKey && "bg-surface-hover",
                day.dayKey === todayKey && "bg-surface-elevated/40",
              )}
              style={{ height: 828 }}
            >
              {hourMarks.map((hour) => (
                <div
                  key={hour}
                  aria-hidden
                  className="absolute inset-x-0 border-t border-border/60"
                  style={{ top: `${((hour * 60 - WINDOW_START_MIN) / WINDOW_SPAN) * 100}%` }}
                />
              ))}
              {timed.map(({ event, top, height, laneCount, lane }) => (
                <EventBlock
                  key={event.id}
                  event={event}
                  category={categoryById.get(event.categoryId ?? "")}
                  dueSoon={dueSet.has(event.id)}
                  style={{
                    top: `${top}%`,
                    height: `${height}%`,
                    left: `calc(${(lane / laneCount) * 100}% + 2px)`,
                    width: `calc(${100 / laneCount}% - 5px)`,
                  }}
                />
              ))}
            </div>
          ))}
        </div>
      </div>

      {totalEvents === 0 ? (
        <p className="mt-3 text-xs text-foreground-subtle">
          No events on {view === "day" ? fullDayLabel(days[0]?.dayKey ?? "") : "this week"}. The
          timetable stays empty until something is actually scheduled.
        </p>
      ) : null}
      {isPending ? (
        <p className="mt-3 text-xs text-foreground-muted" role="status">
          Updating the calendar…
        </p>
      ) : null}
    </section>
  );
}

type Placed = {
  event: CalendarEvent;
  top: number;
  height: number;
  lane: number;
  laneCount: number;
};

/**
 * Greedy lane packing: events that overlap in time sit side by side instead
 * of hiding each other. Positions are percentages of the 06:00–24:00 window,
 * clamped to the visible range.
 */
function layoutTimedBlocks(events: CalendarEvent[]): Placed[] {
  const sorted = [...events].sort((a, b) => a.startAt.localeCompare(b.startAt));
  const laneEnds: number[] = [];
  const placed = sorted.map((event) => {
    const startMin = minutesFromWallClock(event.startAt);
    let endMin = minutesFromWallClock(event.endAt);
    if (endMin <= startMin) endMin = startMin + 30;
    let lane = laneEnds.findIndex((end) => end <= startMin);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(endMin);
    } else {
      laneEnds[lane] = endMin;
    }
    return { event, startMin, endMin, lane };
  });

  const laneCount = Math.max(1, laneEnds.length);
  return placed.map(({ event, startMin, endMin, lane }) => {
    const clampedStart = Math.max(startMin, WINDOW_START_MIN);
    const clampedEnd = Math.min(Math.max(endMin, clampedStart + 15), WINDOW_END_MIN);
    return {
      event,
      lane,
      laneCount,
      top: ((clampedStart - WINDOW_START_MIN) / WINDOW_SPAN) * 100,
      height: ((clampedEnd - clampedStart) / WINDOW_SPAN) * 100,
    };
  });
}
