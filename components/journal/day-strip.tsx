import Link from "next/link";
// The generated route type list is rebuilt at build time and predates these pages,
// so internal hrefs carry the workspace's usual `Route` cast.
import type { Route } from "next";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { buildMonthGrid, monthDayBounds, type JournalDay } from "@/lib/data/journal";
import { MONTHS, cn } from "@/lib/utils";
import { buttonClasses } from "@/components/ui/button";

/**
 * The month strip: one cell per Asia/Manila day, marked from real documents only.
 *
 * A filled dot means an entry with body text exists. A hollow dot means a document
 * exists for the day but nothing was written in it yet. Days in the past with no
 * document open a new entry for that date; future days are not clickable, because
 * a journal does not have tomorrow yet.
 */

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function DayStrip({
  year,
  month,
  days,
  today,
}: {
  year: number;
  month: number;
  days: Record<string, JournalDay>;
  today: string;
}) {
  const weeks = buildMonthGrid(year, month);
  const bounds = monthDayBounds(year, month);
  const entryCount = Object.values(days).length;

  return (
    <section aria-labelledby="strip-heading" className="rounded-md border border-border bg-surface">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div>
          <h2 id="strip-heading" className="font-display text-xl text-foreground">
            {MONTHS[month - 1]} {year}
          </h2>
          <p className="text-xs text-foreground-muted">
            {entryCount === 0
              ? "No entries this month"
              : `${entryCount} entr${entryCount === 1 ? "y" : "ies"} this month`}
          </p>
        </div>

        <nav aria-label="Change month" className="flex items-center gap-1">
          <Link
            href={shiftMonth(year, month, -1)}
            aria-label={`Previous month, ${previousLabel(year, month)}`}
            className={buttonClasses("ghost", "sm", "px-2")}
          >
            <ChevronLeft className="size-4" aria-hidden />
          </Link>
          <Link
            href={"/dashboard/journal" as Route}
            className="rounded-sm px-2 text-xs text-foreground-muted hover:text-foreground"
          >
            Today
          </Link>
          <Link
            href={shiftMonth(year, month, 1)}
            aria-label={`Next month, ${nextLabel(year, month)}`}
            className={buttonClasses("ghost", "sm", "px-2")}
          >
            <ChevronRight className="size-4" aria-hidden />
          </Link>
        </nav>
      </header>

      <table className="w-full border-collapse table-fixed">
        <caption className="sr-only">
          Calendar of journal entries for {MONTHS[month - 1]} {year}
        </caption>
        <thead>
          <tr>
            {WEEKDAYS.map((weekday) => (
              <th
                key={weekday}
                scope="col"
                className="px-1 py-2 text-[11px] font-medium tracking-wide text-foreground-subtle uppercase"
              >
                {weekday.slice(0, 2)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week, index) => (
            <tr key={week[0]?.key ?? index}>
              {week.map((cell) => {
                const entry = days[cell.key];
                const isToday = cell.key === today;
                const isFuture = cell.key > bounds.end && cell.key > today;
                const outside = !cell.inMonth;

                const label = `${cell.key}${entry ? ", journal entry" : ""}${isToday ? ", today" : ""}`;

                if (isFuture) {
                  return (
                    <td key={cell.key} className="p-0.5">
                      <span
                        aria-label={`${cell.key}, no entry yet`}
                        className="flex h-11 flex-col items-center justify-center gap-1 rounded-sm text-foreground-subtle opacity-40"
                      >
                        <span className="text-sm tabular-nums">{cell.day}</span>
                      </span>
                    </td>
                  );
                }

                const href: Route = entry
                  ? (`/dashboard/journal/${entry.entryId}` as Route)
                  : (`/dashboard/journal/new?date=${cell.key}` as Route);

                return (
                  <td key={cell.key} className="p-0.5">
                    <Link
                      href={href}
                      aria-label={label}
                      aria-current={isToday ? "date" : undefined}
                      className={cn(
                        "flex h-11 flex-col items-center justify-center gap-1 rounded-sm border transition-colors duration-150",
                        outside ? "border-transparent text-foreground-subtle" : "text-foreground",
                        entry
                          ? "border-border bg-surface-elevated hover:border-border-strong"
                          : "border-transparent hover:bg-surface-hover",
                        isToday && "outline-2 outline-offset-1 outline-accent",
                      )}
                    >
                      <span className="text-sm tabular-nums">{cell.day}</span>
                      {entry ? (
                        <span
                          aria-hidden
                          className={cn(
                            "size-1.5 rounded-full",
                            entry.hasContent ? "bg-accent" : "border border-border-strong",
                          )}
                        />
                      ) : null}
                    </Link>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      <footer className="flex flex-wrap items-center gap-4 border-t border-border px-4 py-3 text-xs text-foreground-subtle">
        <span className="flex items-center gap-1.5">
          <span className="size-1.5 rounded-full bg-accent" aria-hidden />
          Written
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-1.5 rounded-full border border-border-strong" aria-hidden />
          Started, empty
        </span>
        <span>Click a day to open it or start it.</span>
      </footer>
    </section>
  );
}

function shiftMonth(year: number, month: number, delta: number): Route {
  const shifted = new Date(Date.UTC(year, month - 1 + delta, 1));
  return `/dashboard/journal?year=${shifted.getUTCFullYear()}&month=${shifted.getUTCMonth() + 1}` as Route;
}

function previousLabel(year: number, month: number): string {
  const shifted = new Date(Date.UTC(year, month - 2, 1));
  return `${MONTHS[shifted.getUTCMonth()]} ${shifted.getUTCFullYear()}`;
}

function nextLabel(year: number, month: number): string {
  const shifted = new Date(Date.UTC(year, month, 1));
  return `${MONTHS[shifted.getUTCMonth()]} ${shifted.getUTCFullYear()}`;
}
