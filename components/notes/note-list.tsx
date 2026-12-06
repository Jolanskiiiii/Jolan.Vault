"use client";

import { useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import { BookmarkCheck, FileText, Star } from "lucide-react";
import { loadMoreNotes, type NotePageRequest } from "@/lib/actions/notes";
import type { NoteListItem } from "@/lib/data/notes";
import { Button } from "@/components/ui/button";
import { Badge, ErrorState } from "@/components/ui/status";
import { formatDate, relativeTime } from "@/lib/utils";

/**
 * The list body for /dashboard/notes. The first page arrives already rendered from
 * the server; "Load more" asks the same query for the next cursor and appends, so
 * filters stay in the URL and the page still works before the button is used.
 */

function NoteCard({ note, categoryNames }: { note: NoteListItem; categoryNames: Record<string, string> }) {
  const categoryName = note.categoryId ? categoryNames[note.categoryId] : undefined;

  return (
    <li>
      <Link
        href={`/dashboard/notes/${note.id}` as Route}
        className="group flex items-start gap-4 rounded-md border border-border bg-surface px-4 py-4 transition-colors duration-150 hover:border-border-strong hover:bg-surface-elevated"
      >
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="truncate font-display text-lg text-foreground group-hover:text-accent">
              {note.title}
            </span>
            {note.favorite ? (
              <Badge tone="accent">
                <Star className="size-3" aria-hidden />
                Favourite
              </Badge>
            ) : null}
          </span>

          {note.excerpt ? (
            <span className="mt-1.5 block text-sm leading-relaxed text-foreground-muted">
              {note.excerpt}
            </span>
          ) : (
            <span className="mt-1.5 block text-sm italic text-foreground-subtle">
              No body yet.
            </span>
          )}

          <span className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-foreground-subtle">
            {categoryName ? <span className="text-foreground-muted">{categoryName}</span> : null}
            {note.tags.slice(0, 4).map((tag) => (
              <span key={tag} className="font-mono">
                #{tag}
              </span>
            ))}
            {note.tags.length > 4 ? <span>+{note.tags.length - 4} tags</span> : null}
            <span title={`Updated ${formatDate(note.updatedAt, "d MMM yyyy · HH:mm")}`}>
              {relativeTime(note.updatedAt)}
            </span>
          </span>
        </span>

        <FileText className="mt-1 size-4 shrink-0 text-foreground-subtle" aria-hidden />
      </Link>
    </li>
  );
}

export function NoteList({
  items,
  nextCursor,
  request,
  categoryNames,
  emptyTitle = "No notes match this view",
  emptyDescription = "Adjust the filters on the left, or write something new.",
}: {
  items: NoteListItem[];
  nextCursor: string | null;
  /** The same filters the server used for this page, replayed for the next one. */
  request: NotePageRequest;
  categoryNames: Record<string, string>;
  emptyTitle?: string;
  emptyDescription?: string;
}) {
  const [rows, setRows] = useState<NoteListItem[]>(items);
  const [cursor, setCursor] = useState<string | null>(nextCursor);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadMore() {
    if (!cursor) return;
    setPending(true);
    setError(null);
    const result = await loadMoreNotes({ ...request, cursor });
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
      <div className="rounded-md border border-dashed border-border px-6 py-14 text-center">
        <h2 className="font-display text-xl text-foreground">{emptyTitle}</h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-foreground-muted">
          {emptyDescription}
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-3">
        {rows.map((note) => (
          <NoteCard key={note.id} note={note} categoryNames={categoryNames} />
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
          <BookmarkCheck className="size-3.5" aria-hidden />
          {pending ? "Loading" : "Load more notes"}
        </Button>
      ) : (
        <p className="text-xs text-foreground-subtle">
          {rows.length} note{rows.length === 1 ? "" : "s"} in this view.
        </p>
      )}
    </div>
  );
}
