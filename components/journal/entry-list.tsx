"use client";

import { useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import { BookOpen, ChevronDown } from "lucide-react";
import { loadMoreEntries } from "@/lib/actions/journal";
import type { JournalListItem } from "@/lib/data/journal";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/status";
import { MONTHS, formatDate, relativeTime } from "@/lib/utils";

/**
 * Entries for the selected month. The first page is server-rendered; the button
 * replays the same year/month through the cursor so browsing does not throw away
 * what is already on screen.
 */

function EntryRow({ entry }: { entry: JournalListItem }) {
  return (
    <li>
      <Link
        href={`/dashboard/journal/${entry.id}` as Route}
        className="group flex items-start gap-4 rounded-md border border-border bg-surface px-4 py-3.5 transition-colors duration-150 hover:border-border-strong hover:bg-surface-elevated"
      >
        <span className="w-12 shrink-0 text-center">
          <span className="block font-display text-xl leading-none text-foreground">
            {formatDate(`${entry.entryDate}T00:00:00`, "d")}
          </span>
          <span className="mt-1 block text-[11px] tracking-wide text-foreground-subtle uppercase">
            {MONTHS[Number(entry.entryDate.slice(5, 7)) - 1]?.slice(0, 3)}
          </span>
        </span>

        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm text-foreground group-hover:text-accent">
            {entry.title || formatDate(`${entry.entryDate}T00:00:00`, "EEEE, d MMMM yyyy")}
          </span>
          {entry.excerpt ? (
            <span className="mt-1 block text-sm leading-relaxed text-foreground-muted">
              {entry.excerpt}
            </span>
          ) : (
            <span className="mt-1 block text-sm italic text-foreground-subtle">
              Day opened, nothing written.
            </span>
          )}
          <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-foreground-subtle">
            {entry.mood ? <span>{entry.mood}</span> : null}
            {entry.tags.slice(0, 4).map((tag) => (
              <span key={tag} className="font-mono">
                #{tag}
              </span>
            ))}
            <span>{relativeTime(entry.updatedAt)}</span>
          </span>
        </span>

        <BookOpen className="mt-1 size-4 shrink-0 text-foreground-subtle" aria-hidden />
      </Link>
    </li>
  );
}

export function EntryList({
  items,
  nextCursor,
  year,
  month,
  emptyTitle = "Nothing written this month",
  emptyDescription = "Pick a day above to start the entry. Days only appear once you save them.",
}: {
  items: JournalListItem[];
  nextCursor: string | null;
  year: number;
  month: number;
  emptyTitle?: string;
  emptyDescription?: string;
}) {
  const [rows, setRows] = useState<JournalListItem[]>(items);
  const [cursor, setCursor] = useState<string | null>(nextCursor);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadMore() {
    if (!cursor) return;
    setPending(true);
    setError(null);
    const result = await loadMoreEntries({ year, month, cursor });
    setPending(false);

    if (!result.ok || !result.data) {
      setError(result.ok ? "The next page came back empty." : result.error);
      return;
    }

    const page = result.data;
    setRows((current) => {
      const seen = new Set(current.map((row) => row.id));
      return [...current, ...page.items.filter((row) => !seen.has(row.id))];
    });
    setCursor(page.nextCursor);
  }

  if (rows.length === 0) {
    return (
      <div className="rounded-md border border-dashed border-border px-6 py-12 text-center">
        <h3 className="font-display text-xl text-foreground">{emptyTitle}</h3>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-foreground-muted">
          {emptyDescription}
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-3">
        {rows.map((entry) => (
          <EntryRow key={entry.id} entry={entry} />
        ))}
      </ul>

      {error ? (
        <ErrorState
          title="The next page did not load"
          message={error}
          action={
            <Button variant="secondary" size="sm" onClick={loadMore}>
              Try again
            </Button>
          }
        />
      ) : null}

      {cursor ? (
        <Button variant="secondary" size="sm" onClick={loadMore} isPending={pending}>
          <ChevronDown className="size-3.5" aria-hidden />
          {pending ? "Loading" : "Load earlier entries"}
        </Button>
      ) : (
        <p className="text-xs text-foreground-subtle">
          {rows.length} entr{rows.length === 1 ? "y" : "ies"} shown for this month.
        </p>
      )}
    </div>
  );
}
