"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Route } from "next";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { Button, IconButton, buttonClasses } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  isDayKey,
  shiftAnchor,
  viewLabel,
  type CalendarView,
} from "@/components/calendar/model";

const VIEWS: Array<{ value: CalendarView; label: string }> = [
  { value: "month", label: "Month" },
  { value: "week", label: "Week" },
  { value: "day", label: "Day" },
];

export function CalendarToolbar({
  view,
  anchorKey,
  todayKey,
}: {
  view: CalendarView;
  anchorKey: string;
  todayKey: string;
}) {
  const router = useRouter();

  function go(nextView: CalendarView, nextAnchor: string) {
    const date = isDayKey(nextAnchor) ? nextAnchor : todayKey;
    router.push(`/dashboard/calendar?view=${nextView}&date=${date}` as Route);
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <p className="font-display text-xl leading-none text-foreground" aria-live="polite">
        {viewLabel(view, anchorKey)}
      </p>

      <div className="flex items-center gap-1" role="group" aria-label="Calendar range">
        <IconButton
          label={`Previous ${view}`}
          variant="secondary"
          onClick={() => go(view, shiftAnchor(view, anchorKey, -1))}
        >
          <ChevronLeft className="size-4" />
        </IconButton>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => go(view, todayKey)}
          disabled={anchorKey === todayKey}
        >
          Today
        </Button>
        <IconButton
          label={`Next ${view}`}
          variant="secondary"
          onClick={() => go(view, shiftAnchor(view, anchorKey, 1))}
        >
          <ChevronRight className="size-4" />
        </IconButton>
      </div>

      <div className="ml-auto flex items-center gap-2">
        <div
          role="group"
          aria-label="Calendar view"
          className="flex items-center gap-0.5 rounded-md border border-border bg-surface p-0.5"
        >
          {VIEWS.map((option) => {
            const active = option.value === view;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={active}
                onClick={() => go(option.value, anchorKey)}
                className={cn(
                  "h-8 rounded-sm px-3 text-xs transition-colors duration-150",
                  active
                    ? "bg-surface-elevated font-medium text-foreground"
                    : "text-foreground-muted hover:bg-surface-hover hover:text-foreground",
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>
        <Link
          href={`/dashboard/calendar/new?date=${anchorKey}` as Route}
          className={buttonClasses("primary", "sm")}
        >
          <Plus className="size-3.5" />
          New event
        </Link>
      </div>
    </div>
  );
}
