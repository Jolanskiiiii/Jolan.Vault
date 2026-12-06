import Link from "next/link";
import type { Route } from "next";
import { BookPlus, CalendarRange, Flame, Search } from "lucide-react";
import { requireOwner } from "@/lib/auth/dal";
import {
  JOURNAL_SEARCH_SCAN,
  getJournalStats,
  listEntries,
  listEntryDays,
  searchEntries,
  todayKey,
} from "@/lib/data/journal";
import { DayStrip } from "@/components/journal/day-strip";
import { EntryList } from "@/components/journal/entry-list";
import { buttonClasses } from "@/components/ui/button";
import { Card, CardBody, CardHeader, PageHeader, SectionHeading } from "@/components/ui/surface";
import { Badge, EmptyState, ErrorState } from "@/components/ui/status";
import { MONTHS, formatDate } from "@/lib/utils";

export const metadata = { title: "Journal" };

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

function clampYear(value: string): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 1970 && parsed <= 2100 ? parsed : new Date().getFullYear();
}

function clampMonth(value: string): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 12 ? parsed : new Date().getMonth() + 1;
}

/**
 * The journal is private by construction: this route sits under the dashboard
 * layout, which awaits the owner session, and no public page reads journal data.
 *
 * Every number on this page comes from stored documents — the streak walks real
 * `entryDate` values and the counts are aggregates, never estimates.
 */
export default async function JournalPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const owner = await requireOwner();
  const params = await searchParams;

  const today = todayKey();
  const year = clampYear(first(params.year) || today.slice(0, 4));
  const month = clampMonth(first(params.month) || today.slice(5, 7));
  const query = first(params.q).trim();

  let view: {
    stats: Awaited<ReturnType<typeof getJournalStats>>;
    days: Awaited<ReturnType<typeof listEntryDays>>;
    monthRows: Awaited<ReturnType<typeof listEntries>>["rows"];
    nextCursor: string | null;
    recent: Awaited<ReturnType<typeof listEntries>>["rows"];
    searchRows: Awaited<ReturnType<typeof listEntries>>["rows"];
    searchCoveredAll: boolean;
  } | null = null;
  let loadError: string | null = null;

  try {
    const [stats, days, monthPage, recentPage] = await Promise.all([
      getJournalStats(owner.uid),
      listEntryDays(owner.uid, year, month),
      listEntries(owner.uid, { year, month }),
      listEntries(owner.uid, { limit: 6 }),
    ]);

    const search = query ? await searchEntries(owner.uid, query) : null;

    view = {
      stats,
      days,
      monthRows: monthPage.rows,
      nextCursor: monthPage.nextCursor,
      recent: recentPage.rows,
      searchRows: search?.rows ?? [],
      searchCoveredAll: search?.coveredEverything ?? true,
    };
  } catch (error) {
    console.error("[journal] read failed", error);
    loadError =
      error instanceof Error && error.name === "FirebaseConfigError"
        ? error.message
        : "Journal entries could not be read. The backend may be unreachable or not configured yet.";
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title="Journal"
        description="One entry per day, kept in Asia/Manila. Private to this workspace and never published."
        actions={
          <Link href={"/dashboard/journal/new" as Route} className={buttonClasses("primary", "sm")}>
            <BookPlus className="size-3.5" aria-hidden />
            Today&rsquo;s entry
          </Link>
        }
      />

      {loadError ? (
        <ErrorState className="mt-6" title="Journal unavailable" message={loadError} />
      ) : null}

      {view ? (
        <>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat
              icon={<CalendarRange className="size-4" aria-hidden />}
              label="Entries stored"
              value={view.stats.totalEntries}
            />
            <Stat
              icon={<Flame className="size-4" aria-hidden />}
              label="Current streak"
              value={view.stats.currentStreak}
              suffix={
                view.stats.streakCapped
                  ? "consecutive days (measured over the last 200)"
                  : "consecutive days"
              }
            />
            <Stat
              label="Longest run"
              value={view.stats.longestStreak}
              suffix="consecutive days on record"
            />
            <Stat label={MONTHS[Number(today.slice(5, 7)) - 1]} value={view.stats.entriesThisMonth} />
          </div>

          <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
            <div className="flex flex-col gap-6">
              <DayStrip
                year={year}
                month={month}
                days={view.days}
                today={today}
              />

              <form action="/dashboard/journal" method="get" className="flex flex-col gap-2">
                <label
                  htmlFor="journal-search"
                  className="text-xs font-medium tracking-wide text-foreground-muted"
                >
                  Search entries
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="journal-search"
                    name="q"
                    type="search"
                    defaultValue={query}
                    placeholder="Title, body or tag"
                    className="h-9 min-w-0 flex-1 rounded-sm border border-border bg-surface px-3 text-sm text-foreground placeholder:text-foreground-subtle focus-visible:outline-2 focus-visible:outline-offset-1"
                  />
                  <input type="hidden" name="year" value={year} />
                  <input type="hidden" name="month" value={month} />
                  <button type="submit" aria-label="Run search" className={buttonClasses("secondary", "sm", "px-2")}>
                    <Search className="size-4" aria-hidden />
                  </button>
                </div>
                <p className="text-xs text-foreground-subtle">
                  There is no full-text index, so this reads the {JOURNAL_SEARCH_SCAN} most recent
                  entries and matches in code.
                  {query && !view.searchCoveredAll ? " Older entries were not searched." : ""}
                </p>
              </form>
            </div>

            <div className="min-w-0">
              {query ? (
                <section aria-label="Search results">
                  <SectionHeading
                    compact
                    title={`Results for “${query}”`}
                    description={`${view.searchRows.length} match${
                      view.searchRows.length === 1 ? "" : "es"
                    } in the recent window. Search reads stored entries only.`}
                  />
                  <div className="mt-4">
                    {view.searchRows.length === 0 ? (
                      <EmptyState
                        title="Nothing matched"
                        description="A shorter phrase may reach further back. Older entries outside the recent window are not searched."
                      />
                    ) : (
                      <ul className="flex flex-col gap-3">
                        {view.searchRows.map((entry) => (
                          <li key={entry.id}>
                            <Link
                              href={`/dashboard/journal/${entry.id}` as Route}
                              className="block rounded-md border border-border bg-surface px-4 py-3 hover:border-border-strong hover:bg-surface-elevated"
                            >
                              <span className="block text-xs text-foreground-subtle">
                                {formatDate(`${entry.entryDate}T00:00:00`, "EEEE, d MMMM yyyy")}
                              </span>
                              <span className="mt-1 block truncate text-sm text-foreground">
                                {entry.title || "Untitled day"}
                              </span>
                              {entry.excerpt ? (
                                <span className="mt-1 block text-sm leading-relaxed text-foreground-muted">
                                  {entry.excerpt}
                                </span>
                              ) : null}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </section>
              ) : (
                <section aria-label={`Entries in ${MONTHS[month - 1]} ${year}`}>
                  <SectionHeading
                    compact
                    title={`${MONTHS[month - 1]} ${year}`}
                    description="Days appear here once saved. The strip above opens or starts any day."
                  />
                  <div className="mt-4">
                    <EntryList
                      items={view.monthRows}
                      nextCursor={view.nextCursor}
                      year={year}
                      month={month}
                    />
                  </div>
                </section>
              )}

              {!query ? (
                <section aria-label="Most recent entries" className="mt-10">
                  <SectionHeading
                    compact
                    title="Most recent"
                    description="Across every month, newest day first."
                  />
                  {view.recent.length === 0 ? (
                    <EmptyState
                      className="mt-4"
                      icon={CalendarRange}
                      title="No entries yet"
                      description="Nothing has been written. Starting today takes one save."
                      action={
                        <Link
                          href={"/dashboard/journal/new" as Route}
                          className={buttonClasses("secondary", "sm")}
                        >
                          Write today
                        </Link>
                      }
                    />
                  ) : (
                    <ul className="mt-4 divide-y divide-border rounded-md border border-border bg-surface">
                      {view.recent.map((entry) => (
                        <li key={entry.id}>
                          <Link
                            href={`/dashboard/journal/${entry.id}` as Route}
                            className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-surface-hover"
                          >
                            <span className="min-w-0 truncate text-sm text-foreground">
                              {entry.title ||
                                formatDate(`${entry.entryDate}T00:00:00`, "d MMMM yyyy")}
                            </span>
                            <span className="shrink-0 text-xs text-foreground-subtle">
                              {formatDate(entry.updatedAt, "d MMM")}
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              ) : null}
            </div>
          </div>
        </>
      ) : (
        <Card className="mt-8">
          <CardHeader
            title="Nothing to show yet"
            description="The reads above did not complete, so no counts, streaks or entries are invented in their place."
          />
        </Card>
      )}
    </div>
  );
}

function Stat({
  icon,
  label,
  value,
  suffix,
}: {
  icon?: React.ReactNode;
  label: string;
  value: number;
  suffix?: string;
}) {
  return (
    <Card>
      <CardBody className="py-4">
        <span className="flex items-center gap-2 text-foreground-subtle">{icon}</span>
        <p className="mt-3 font-display text-3xl text-foreground tabular-nums">{value}</p>
        <p className="mt-1 text-xs tracking-wide text-foreground-muted uppercase">{label}</p>
        {suffix ? (
          <p className="mt-1 text-xs text-foreground-subtle">
            <Badge tone="neutral">{suffix}</Badge>
          </p>
        ) : null}
      </CardBody>
    </Card>
  );
}
