"use client";

import Link from "next/link";
import type { Route } from "next";
import { Bell } from "lucide-react";
import type { CalendarEvent, Category } from "@/types/models";
import { cn, formatTime } from "@/lib/utils";
import {
  endDayKeyOf,
  isDayBandEvent,
  shortDayLabel,
  startDayKeyOf,
} from "@/components/calendar/model";

export function categoryColor(category: Category | null | undefined): string | undefined {
  return category?.color ?? undefined;
}

/**
 * A month/week cell chip. Dragging is the pointer path; the detail page's
 * date input is the keyboard-equivalent alternative, so the chip itself just
 * declares the affordance.
 */
export function EventChip({
  event,
  dayKey,
  category,
  dueSoon,
}: {
  event: CalendarEvent;
  dayKey: string;
  category: Category | null | undefined;
  dueSoon: boolean;
}) {
  const continues = startDayKeyOf(event) !== dayKey;
  const band = isDayBandEvent(event);
  const color = categoryColor(category);

  const label = [
    continues ? `Continues: ${event.title}` : event.title,
    band ? (event.allDay ? "all-day" : "spans multiple days") : null,
    !band && !continues ? `${formatTime(event.startAt)} to ${formatTime(event.endAt)}` : null,
    dueSoon ? "reminder window is open" : null,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <Link
      href={`/dashboard/calendar/${event.id}` as Route}
      draggable
      onDragStart={(event_) => {
        event_.dataTransfer.setData("text/plain", event.id);
        event_.dataTransfer.effectAllowed = "move";
      }}
      aria-label={label}
      title={`${event.title} — drag onto another day to reschedule`}
      className={cn(
        "flex min-w-0 items-center gap-1 rounded-sm border border-border bg-surface-elevated px-1.5 py-0.5 text-[11px] leading-snug transition-colors duration-150 hover:bg-surface-hover",
        band ? "border-l-2 border-l-accent font-medium text-foreground" : "text-foreground",
        dueSoon && "border-warning/60",
      )}
      style={color ? { borderInlineStartColor: color } : undefined}
    >
      {dueSoon ? <Bell className="size-3 shrink-0 text-warning" aria-hidden /> : null}
      {!band && !continues ? (
        <span className="shrink-0 tabular-nums text-foreground-muted">{formatTime(event.startAt)}</span>
      ) : null}
      <span className="truncate">{event.title}</span>
      {continues ? <span className="shrink-0 text-foreground-subtle">cont.</span> : null}
    </Link>
  );
}

/** The compact timed block used by the week/day timetable columns. */
export function EventBlock({
  event,
  category,
  dueSoon,
  style,
}: {
  event: CalendarEvent;
  category: Category | null | undefined;
  dueSoon: boolean;
  style: React.CSSProperties;
}) {
  const color = categoryColor(category);
  const endsTomorrow = endDayKeyOf(event) !== startDayKeyOf(event);

  return (
    <Link
      href={`/dashboard/calendar/${event.id}` as Route}
      draggable
      onDragStart={(event_) => {
        event_.dataTransfer.setData("text/plain", event.id);
        event_.dataTransfer.effectAllowed = "move";
      }}
      style={{ ...style, borderInlineStartColor: color ?? undefined }}
      aria-label={`${event.title}, ${formatTime(event.startAt)} to ${formatTime(event.endAt)}${dueSoon ? ", reminder window is open" : ""}`}
      title={`${event.title} — drag onto another day to reschedule`}
      className={cn(
        "absolute z-10 flex min-h-6 flex-col overflow-hidden rounded-sm border border-border border-l-2 bg-surface-elevated px-1.5 py-1 text-left shadow-elevated transition-colors duration-150 hover:bg-surface-hover",
        dueSoon && "border-warning/60",
      )}
    >
      <span className="truncate text-[11px] font-medium leading-tight text-foreground">
        {event.title}
      </span>
      <span className="truncate text-[10px] leading-tight tabular-nums text-foreground-muted">
        {formatTime(event.startAt)} – {endsTomorrow ? "midnight" : formatTime(event.endAt)}
      </span>
      {dueSoon ? <Bell className="absolute right-1 top-1 size-3 text-warning" aria-hidden /> : null}
    </Link>
  );
}

export function BandChip({
  event,
  dayKey,
  category,
  dueSoon,
}: {
  event: CalendarEvent;
  dayKey: string;
  category: Category | null | undefined;
  dueSoon: boolean;
}) {
  const starts = startDayKeyOf(event);
  const ends = endDayKeyOf(event);
  const continues = starts !== dayKey;
  const color = categoryColor(category);

  const spanNote =
    starts === ends ? (event.allDay ? "All day" : null) : `Day ${shortDayLabel(starts)} – ${shortDayLabel(ends)}`;

  return (
    <Link
      href={`/dashboard/calendar/${event.id}` as Route}
      draggable
      onDragStart={(event_) => {
        event_.dataTransfer.setData("text/plain", event.id);
        event_.dataTransfer.effectAllowed = "move";
      }}
      style={color ? { borderInlineStartColor: color } : undefined}
      aria-label={`${continues ? `Continues: ${event.title}` : event.title}, ${spanNote ?? "all-day"}${dueSoon ? ", reminder window is open" : ""}`}
      title={`${event.title} — drag onto another day to reschedule`}
      className={cn(
        "flex min-w-0 items-center gap-1.5 rounded-sm border border-border border-l-2 bg-surface-elevated px-1.5 py-0.5 text-[11px] leading-snug transition-colors duration-150 hover:bg-surface-hover",
        dueSoon && "border-warning/60",
      )}
    >
      {dueSoon ? <Bell className="size-3 shrink-0 text-warning" aria-hidden /> : null}
      <span className="truncate font-medium text-foreground">{event.title}</span>
      <span className="shrink-0 text-foreground-muted">
        {continues ? "cont." : (spanNote ?? "All day")}
      </span>
    </Link>
  );
}
