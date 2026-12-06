"use client";

import Link from "next/link";
import type { Route } from "next";
import { useState } from "react";
import { Code2, Pencil, Star, Trash2 } from "lucide-react";
import { deleteSnippet, toggleFavorite } from "@/lib/actions/snippets";
import { Badge, EmptyState } from "@/components/ui/status";
import { IconButton } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { languageLabel } from "@/components/snippets/language-labels";
import { formatDate, truncate } from "@/lib/utils";
import type { CodeLanguage } from "@/types/models";

/**
 * One snippet in the library list.
 *
 * The row receives a short preview rather than the stored code: a page of 200
 * snippets could otherwise ship megabytes of source to the browser just to show a
 * card. Editing and copying happen on the detail page, where the full text is
 * already loaded and highlighted.
 */
export type SnippetCardData = {
  id: string;
  title: string;
  language: CodeLanguage;
  description: string;
  tags: string[];
  favorite: boolean;
  updatedAt: string;
  preview: string;
};

export function SnippetCard({
  snippet,
  categoryName,
}: {
  snippet: SnippetCardData;
  categoryName: string | null;
}) {
  const { notify } = useToast();
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  function onFavorite() {
    const data = new FormData();
    data.set("id", snippet.id);
    void (async () => {
      const result = await toggleFavorite(data);
      if (result.ok) {
        notify("success", result.data.favorite ? "Added to favourites" : "Removed from favourites");
      } else {
        notify("error", result.error);
      }
    })();
  }

  async function onConfirmDelete() {
    setDeleting(true);
    const result = await deleteSnippet(snippet.id);
    setDeleting(false);
    setConfirming(false);
    if (result.ok) notify("success", "Snippet deleted", `“${truncate(snippet.title, 40)}” was removed.`);
    else notify("error", result.error);
  }

  return (
    <li className="flex flex-col rounded-md border border-border bg-surface">
      <div className="flex items-start justify-between gap-3 px-4 pt-4">
        <div className="min-w-0">
          <Link
            href={`/dashboard/snippets/${snippet.id}`}
            className="block truncate text-sm text-foreground underline-offset-2 hover:underline focus-visible:underline"
          >
            {snippet.title}
          </Link>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-foreground-subtle">
            <Badge tone="neutral">{languageLabel(snippet.language)}</Badge>
            {categoryName ? <span>{categoryName}</span> : null}
            <span>Updated {formatDate(snippet.updatedAt, "d MMM yyyy")}</span>
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <IconButton
            label={snippet.favorite ? "Remove from favourites" : "Add to favourites"}
            onClick={onFavorite}
            className={snippet.favorite ? "text-accent" : undefined}
          >
            <Star className="size-4" aria-hidden fill={snippet.favorite ? "currentColor" : "none"} />
          </IconButton>
          <Link
            href={`/dashboard/snippets/${snippet.id}`}
            aria-label={`Open ${snippet.title} to edit or copy`}
            title={`Open ${snippet.title}`}
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-sm border border-transparent p-0 text-foreground-muted hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            <Pencil className="size-4" aria-hidden />
          </Link>
          <IconButton
            label={`Delete ${snippet.title}`}
            onClick={() => setConfirming(true)}
            className="hover:text-danger"
          >
            <Trash2 className="size-4" aria-hidden />
          </IconButton>
        </div>
      </div>

      {snippet.description ? (
        <p className="line-clamp-2 px-4 pt-2 text-xs leading-relaxed text-foreground-muted">
          {snippet.description}
        </p>
      ) : null}

      <pre
        aria-hidden
        tabIndex={-1}
        className="mx-4 mt-3 max-h-28 overflow-hidden rounded-sm border border-border bg-midnight-800 p-3 font-mono text-[12px] leading-relaxed text-ice-100"
      >
        {snippet.preview}
      </pre>

      {snippet.tags.length ? (
        <p className="px-4 pb-4 pt-3 font-mono text-xs text-foreground-subtle">
          {snippet.tags.map((tag) => `#${tag}`).join(" ")}
        </p>
      ) : (
        <span className="pb-4" />
      )}

      <ConfirmDialog
        open={confirming}
        title="Delete this snippet?"
        confirmLabel="Delete snippet"
        isPending={deleting}
        onCancel={() => setConfirming(false)}
        onConfirm={onConfirmDelete}
        body={
          <>
            <p>
              “{snippet.title}” and its {snippet.language === "bash" ? "shell" : languageLabel(snippet.language)}{" "}
              source are permanently removed from the Code Library. This cannot be undone.
            </p>
            <p className="mt-2">
              Nothing is deleted from your files or repositories — only this saved copy.
            </p>
          </>
        }
      />
    </li>
  );
}

/**
 * Empty state for a filtered list. Renders inside a row of the grid, so the shape
 * matches the cards around it. The clear action is a plain link: the URL holds the
 * filters, so no client code is needed to reset them.
 */
export function SnippetListEmpty({ clearHref }: { clearHref: string }) {
  return (
    <div className="sm:col-span-2 xl:col-span-3">
      <EmptyState
        icon={Code2}
        title="No snippets match"
        description="Nothing in the library fits these filters. Change the language chip or the search term."
        action={
          <Link
            href={clearHref as Route}
            className="inline-flex h-10 items-center justify-center rounded-sm border border-border bg-surface px-4 text-sm text-foreground hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            Clear filters
          </Link>
        }
      />
    </div>
  );
}
