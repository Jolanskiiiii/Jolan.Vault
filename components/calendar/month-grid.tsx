"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Route } from "next";
import type { CalendarEvent, Category } from "@/types/models";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/ui/toast";
import { moveEvent } from "@/lib/actions/calendar";
import { EventChip } from "@/components/calendar/event-chip";
import {
  addDaysKey,
  addMonthsKey,
  endOfWeekKey,
  fullDayLabel,
  shortDayLabel,
  startOfWeekKey,
  WEEKDAYS_SHORT,
  type GridCell,
} from "@/components/calendar/model";

const MAX_VISIBLE = 4;

export function MonthGrid({
  cells,
  grouped,
  selectedKey,
  todayKey,
  dueIds,
  categories,
  label,
}: {
  cells: GridCell[];
  grouped: Record<string, CalendarEvent[]>;
  selectedKey: string;
  todayKey: string;
  dueIds: string[];
  categories: Category[];
  label: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [isPending, startTransition] = useTransition();
  const [activeKey, setActiveKey] = useState(selectedKey);
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);
  const cellRefs = useRef(new Map<string, HTMLDivElement>());

  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const dueSet = useMemo(() => new Set(dueIds), [dueIds]);
  const bounds = useMemo(
    () => ({ first: cells[0]?.dayKey ?? "", last: cells.at(-1)?.dayKey ?? "" }),
    [cells],
  );
  const totalEvents = useMemo(
    () => Object.values(grouped).reduce((sum, list) => sum + list.length, 0),
    [grouped],
  );

  function navigate(dayKey: string, mode: "select" | "day") {
    const view = mode === "day" ? "day" : "month";
    router.push(`/dashboard/calendar?view=${view}&date=${dayKey}` as Route);
  }

  function focusCell(next: string) {
    const clamped = next < bounds.first ? bounds.first : next > bounds.last ? bounds.last : next;
    setActiveKey(clamped);
    cellRefs.current.get(clamped)?.focus();
  }

  function onKeyDown(keydown: React.KeyboardEvent, dayKey: string) {
    const moves: Record<string, (key: string) => string> = {
      ArrowLeft: (k) => addDaysKey(k, -1),
      ArrowRight: (k) => addDaysKey(k, 1),
      ArrowUp: (k) => addDaysKey(k, -7),
      ArrowDown: (k) => addDaysKey(k, 7),
      Home: (k) => startOfWeekKey(k),
      End: (k) => endOfWeekKey(k),
      PageUp: (k) => addMonthsKey(k, -1),
      PageDown: (k) => addMonthsKey(k, 1),
    };

    if (keydown.key === "Enter") {
      keydown.preventDefault();
      navigate(dayKey, "day");
      return;
    }
    if (keydown.key === " ") {
      keydown.preventDefault();
      navigate(dayKey, "select");
      return;
    }
    const move = moves[keydown.key];
    if (!move) return;
    keydown.preventDefault();
    focusCell(move(dayKey));
  }

  function handleDrop(drop: React.DragEvent, dayKey: string) {
    drop.preventDefault();
    setDragOverKey(null);
    const eventId = drop.dataTransfer.getData("text/plain");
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

  const rows: GridCell[][] = [];
  for (let index = 0; index < cells.length; index += 7) rows.push(cells.slice(index, index + 7));

  return (
    <section aria-label={`${label} calendar`}>
      <div
        role="grid"
        aria-label={`${label} calendar, weeks start on Monday. Drag an event onto a day to reschedule it.`}
        aria-busy={isPending || undefined}
        className="overflow-hidden rounded-md border border-border bg-surface"
      >
        <div role="row" className="grid grid-cols-7 border-b border-border bg-surface-elevated">
          {WEEKDAYS_SHORT.map((day) => (
            <div
              key={day}
              role="columnheader"
              className="px-2 py-1.5 text-center text-[11px] font-medium uppercase tracking-wider text-foreground-muted"
            >
              {day}
            </div>
          ))}
        </div>

        {rows.map((row, rowIndex) => (
          <div
            key={row[0].dayKey}
            role="row"
            className={cn(
              "grid grid-cols-7",
              rowIndex < rows.length - 1 && "border-b border-border",
              "[&>*:nth-child(7n)]:border-r-0",
            )}
          >
            {row.map((cell) => {
              const events = grouped[cell.dayKey] ?? [];
              const visible = events.slice(0, MAX_VISIBLE);
              const hidden = events.length - visible.length;
              const isSelected = cell.dayKey === selectedKey;
              const isToday = cell.dayKey === todayKey;

              return (
                <div
                  key={cell.dayKey}
                  ref={(node) => {
                    if (node) cellRefs.current.set(cell.dayKey, node);
                    else cellRefs.current.delete(cell.dayKey);
                  }}
                  role="gridcell"
                  tabIndex={activeKey === cell.dayKey ? 0 : -1}
                  aria-selected={isSelected}
                  aria-label={`${fullDayLabel(cell.dayKey)}${isToday ? ", today" : ""}${cell.inMonth ? "" : ", outside this month"}${events.length === 0 ? ", no events" : `, ${events.length} event${events.length === 1 ? "" : "s"}`} — use arrow keys to move, Enter to open the day`}
                  onClick={() => navigate(cell.dayKey, "select")}
                  onDoubleClick={() => navigate(cell.dayKey, "day")}
                  onKeyDown={(event) => onKeyDown(event, cell.dayKey)}
                  onFocus={() => setActiveKey(cell.dayKey)}
                  onDragOver={(event) => {
                    event.preventDefault();
                    event.dataTransfer.dropEffect = "move";
                    setDragOverKey(cell.dayKey);
                  }}
                  onDragLeave={() => setDragOverKey((current) => (current === cell.dayKey ? null : current))}
                  onDrop={(event) => handleDrop(event, cell.dayKey)}
                  className={cn(
                    "group relative flex min-h-24 flex-col gap-1 border-r border-border p-1.5 align-top transition-colors duration-150",
                    "focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent",
                    cell.inMonth ? "bg-surface" : "bg-background",
                    dragOverKey === cell.dayKey && "bg-surface-hover",
                    isSelected && "-outline-offset-1 outline outline-1 outline-accent",
                  )}
                >
                  <div className="flex items-baseline justify-between gap-1">
                    <span
                      className={cn(
                        "text-xs tabular-nums",
                        cell.inMonth ? "text-foreground-muted" : "text-foreground-subtle",
                        isToday && "font-semibold text-accent",
                      )}
                    >
                      {cell.dayNumber}
                      {isToday ? (
                        <span className="ml-1 text-[10px] font-medium uppercase tracking-wide">now</span>
                      ) : null}
                    </span>
                    <button
                      type="button"
                      aria-label={`Open day view for ${fullDayLabel(cell.dayKey)}`}
                      onClick={(click) => {
                        click.stopPropagation();
                        navigate(cell.dayKey, "day");
                      }}
                      className="rounded-sm px-1 text-[10px] text-foreground-subtle opacity-0 transition-opacity duration-150 hover:text-accent focus-visible:opacity-100 group-hover:opacity-100"
                    >
                      Day
                    </button>
                  </div>

                  <div className="flex min-w-0 flex-col gap-0.5">
                    {visible.map((event) => (
                      <EventChip
                        key={`${cell.dayKey}-${event.id}`}
                        event={event}
                        dayKey={cell.dayKey}
                        category={categoryById.get(event.categoryId ?? "")}
                        dueSoon={dueSet.has(event.id)}
                      />
                    ))}
                    {hidden > 0 ? (
                      <button
                        type="button"
                        onClick={(click) => {
                          click.stopPropagation();
                          navigate(cell.dayKey, "day");
                        }}
                        className="self-start rounded-sm px-1 text-[11px] text-foreground-muted hover:text-accent"
                      >
                        +{hidden} more
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {totalEvents === 0 ? (
        <p className="mt-3 text-xs text-foreground-subtle">
          Nothing scheduled in {label}. Days stay quiet until you add events — select a day and use
          “New event”, or drag an event onto a day to reschedule it.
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
