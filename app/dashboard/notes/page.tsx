import Link from "next/link";
import type { Route } from "next";
import { BookMarked, NotebookText, Search, Star, X } from "lucide-react";
import { requireOwner } from "@/lib/auth/dal";
import { listCategories } from "@/lib/data/categories";
import {
  NOTE_SEARCH_SCAN,
  countAllNotes,
  countFavoriteNotes,
  listNoteTags,
  listNotes,
  searchNotes,
  type NoteSort,
} from "@/lib/data/notes";
import type { NotePageRequest } from "@/lib/actions/notes";
import { CategoryManagerButton } from "@/components/categories/category-manager";
import { NoteList } from "@/components/notes/note-list";
import { buttonClasses } from "@/components/ui/button";
import { Badge, ErrorState } from "@/components/ui/status";
import { PageHeader } from "@/components/ui/surface";
import { cn } from "@/lib/utils";

export const metadata = { title: "Notes" };

const SORTS: Array<{ value: NoteSort; label: string }> = [
  { value: "updated", label: "Recently edited" },
  { value: "created", label: "Recently created" },
  { value: "title", label: "Title A–Z" },
];

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

/**
 * Notes is a private workspace surface: everything rendered here is read through
 * the owner's session, and nothing about it is exposed on the public pages.
 */
export default async function NotesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const owner = await requireOwner();
  const params = await searchParams;

  const query = first(params.q).trim();
  const categoryId = first(params.category) || null;
  const tag = first(params.tag).toLowerCase() || null;
  const favorite = first(params.favorite) === "1";
  const sortParam = first(params.sort);
  const sort: NoteSort = (SORTS.some((entry) => entry.value === sortParam)
    ? sortParam
    : "updated") as NoteSort;

  const filters = { sort, categoryId, tag, favorite };

  const request: NotePageRequest = { sort, categoryId, tag, projectId: null, favorite, query };

  let view: {
    categories: Awaited<ReturnType<typeof listCategories>>;
    tags: Awaited<ReturnType<typeof listNoteTags>>;
    rows: Awaited<ReturnType<typeof listNotes>>["rows"];
    nextCursor: string | null;
    total: number;
    favorites: number;
    scanned: number | null;
    coveredEverything: boolean;
  } | null = null;
  let loadError: string | null = null;

  try {
    const [categories, tags, total, favorites, page] = await Promise.all([
      listCategories(owner.uid, "note"),
      listNoteTags(owner.uid),
      countAllNotes(owner.uid),
      countFavoriteNotes(owner.uid),
      query ? searchNotes(owner.uid, query, filters) : listNotes(owner.uid, filters),
    ]);

    view = {
      categories,
      tags,
      total,
      favorites,
      scanned: page.scanned,
      coveredEverything: page.coveredEverything,
      rows: page.rows,
      nextCursor: page.nextCursor,
    };
  } catch (error) {
    console.error("[notes] list read failed", error);
    loadError =
      error instanceof Error && error.name === "FirebaseConfigError"
        ? error.message
        : "Notes could not be read. The backend may be unreachable or not configured yet.";
  }

  const categoryNames = Object.fromEntries(
    (view?.categories ?? []).map((category) => [category.id, category.name]),
  );

  const activeFilters = [
    categoryId
      ? { key: "category", label: categoryNames[categoryId] ?? "Category", params: "category" }
      : null,
    tag ? { key: "tag", label: `#${tag}`, params: "tag" } : null,
    favorite ? { key: "favorite", label: "Favourites", params: "favorite" } : null,
    query ? { key: "q", label: `“${query}”`, params: "q" } : null,
  ].filter((chip): chip is { key: string; label: string; params: string } => Boolean(chip));

  function linkWith(overrides: Record<string, string | null>): Route {
    const search = new URLSearchParams();
    const merged: Record<string, string | null> = {
      q: query || null,
      category: categoryId,
      tag,
      favorite: favorite ? "1" : null,
      sort: sort === "updated" ? null : sort,
      ...overrides,
    };
    for (const [key, value] of Object.entries(merged)) {
      if (value) search.set(key, value);
    }
    const suffix = search.toString();
    return (suffix ? `/dashboard/notes?${suffix}` : "/dashboard/notes") as Route;
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title="Notes"
        description="Working knowledge that does not belong to a single task. Private to this workspace."
        actions={
          <Link href={"/dashboard/notes/new" as Route} className={buttonClasses("primary", "sm")}>
            <NotebookText className="size-3.5" aria-hidden />
            New note
          </Link>
        }
      />

      {loadError ? (
        <ErrorState className="mt-6" title="Notes unavailable" message={loadError} />
      ) : null}

      {view ? (
        <div className="mt-8 grid gap-8 lg:grid-cols-[15rem_minmax(0,1fr)]">
          <aside className="flex flex-col gap-6">
            <form action="/dashboard/notes" method="get" className="flex flex-col gap-2">
              <label
                htmlFor="notes-search"
                className="text-xs font-medium tracking-wide text-foreground-muted"
              >
                Search notes
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="notes-search"
                  name="q"
                  type="search"
                  defaultValue={query}
                  placeholder="Title, body or tag"
                  className="h-9 min-w-0 flex-1 rounded-sm border border-border bg-surface px-3 text-sm text-foreground placeholder:text-foreground-subtle focus-visible:outline-2 focus-visible:outline-offset-1"
                />
                <button
                  type="submit"
                  aria-label="Run search"
                  className={buttonClasses("secondary", "sm", "px-2")}
                >
                  <Search className="size-4" aria-hidden />
                </button>
              </div>
              {sort !== "updated" ? <input type="hidden" name="sort" value={sort} /> : null}
              <p className="text-xs text-foreground-subtle">
                Firestore has no full-text index, so this reads the {NOTE_SEARCH_SCAN} most recently
                edited notes and matches in order.
                {query && !view.coveredEverything ? " Older notes were not searched." : ""}
              </p>
            </form>

            <nav aria-label="Note views" className="flex flex-col gap-1">
              <p className="eyebrow">Views</p>
              <Link
                href={linkWith({ category: null, tag: null, favorite: null })}
                className={cn(
                  "flex items-center justify-between rounded-sm px-2 py-1.5 text-sm hover:bg-surface-hover",
                  !categoryId && !tag && !favorite
                    ? "bg-surface-elevated text-foreground"
                    : "text-foreground-muted",
                )}
              >
                All notes
                <span className="font-mono text-xs text-foreground-subtle tabular-nums">
                  {view.total}
                </span>
              </Link>
              <Link
                href={linkWith({ favorite: favorite ? null : "1", category: null, tag: null })}
                className={cn(
                  "flex items-center justify-between rounded-sm px-2 py-1.5 text-sm hover:bg-surface-hover",
                  favorite ? "bg-surface-elevated text-foreground" : "text-foreground-muted",
                )}
              >
                <span className="flex items-center gap-1.5">
                  <Star className="size-3.5" aria-hidden />
                  Favourites
                </span>
                <span className="font-mono text-xs text-foreground-subtle tabular-nums">
                  {view.favorites}
                </span>
              </Link>
            </nav>

            <section aria-label="Categories" className="flex flex-col gap-1">
              <div className="flex items-baseline justify-between gap-2">
                <p className="eyebrow">Categories</p>
                <CategoryManagerButton
                  ownerId={owner.uid}
                  kind="note"
                  categories={view.categories}
                />
              </div>
              {view.categories.length === 0 ? (
                <p className="text-xs text-foreground-subtle">
                  None yet — use Manage to create the first one.
                </p>
              ) : (
                view.categories.map((category) => (
                  <Link
                    key={category.id}
                    href={linkWith({ category: categoryId === category.id ? null : category.id })}
                    aria-current={categoryId === category.id ? "true" : undefined}
                    className={cn(
                      "flex items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-surface-hover",
                      categoryId === category.id
                        ? "bg-surface-elevated text-foreground"
                        : "text-foreground-muted",
                    )}
                  >
                    <span
                      aria-hidden
                      className="size-2 shrink-0 rounded-full border border-border"
                      style={{ background: category.color ?? "transparent" }}
                    />
                    <span className="min-w-0 truncate">{category.name}</span>
                  </Link>
                ))
              )}
            </section>

            <section aria-label="Tags" className="flex flex-wrap gap-1.5">
              <p className="eyebrow w-full">Tags</p>
              {view.tags.length === 0 ? (
                <p className="text-xs text-foreground-subtle">
                  Tags appear here once notes carry them.
                </p>
              ) : (
                view.tags.map((entry) => (
                  <Link
                    key={entry.tag}
                    href={linkWith({ tag: tag === entry.tag ? null : entry.tag })}
                    aria-current={tag === entry.tag ? "true" : undefined}
                    className={cn(
                      "rounded-sm border px-2 py-0.5 font-mono text-xs transition-colors duration-150",
                      tag === entry.tag
                        ? "border-accent/50 bg-accent/12 text-accent"
                        : "border-border text-foreground-muted hover:border-border-strong hover:text-foreground",
                    )}
                  >
                    #{entry.tag}
                    <span className="ml-1 text-foreground-subtle">{entry.count}</span>
                  </Link>
                ))
              )}
            </section>
          </aside>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <nav aria-label="Sort notes" className="flex items-center gap-1">
                <span className="text-xs text-foreground-subtle">Sort</span>
                {SORTS.map((option) => (
                  <Link
                    key={option.value}
                    href={linkWith({ sort: option.value })}
                    aria-current={sort === option.value ? "true" : undefined}
                    className={cn(
                      "rounded-sm px-2 py-1 text-xs transition-colors duration-150",
                      sort === option.value
                        ? "bg-surface-elevated text-foreground"
                        : "text-foreground-muted hover:text-foreground",
                    )}
                  >
                    {option.label}
                  </Link>
                ))}
              </nav>

              {activeFilters.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  {activeFilters.map((chip) => (
                    <Link
                      key={chip.key}
                      href={linkWith({ [chip.params]: null })}
                      aria-label={`Clear filter ${chip.label}`}
                      className="inline-flex items-center gap-1 rounded-sm border border-border bg-surface-elevated px-2 py-0.5 text-xs text-foreground-muted hover:text-foreground"
                    >
                      {chip.label}
                      <X className="size-3" aria-hidden />
                    </Link>
                  ))}
                </div>
              ) : null}
            </div>

            {query ? (
              <p className="mt-3 flex items-center gap-2 text-xs text-foreground-muted">
                <BookMarked className="size-3.5" aria-hidden />
                {view.rows.length} match{view.rows.length === 1 ? "" : "es"} within{" "}
                {view.scanned} recent notes.
              </p>
            ) : null}

            <div className="mt-4">
              <NoteList
                items={view.rows}
                nextCursor={view.nextCursor}
                request={request}
                categoryNames={categoryNames}
                emptyTitle={query ? "Nothing matched" : "No notes in this view"}
                emptyDescription={
                  query
                    ? "Try a shorter phrase, or clear the other filters. Only the most recent notes are searched."
                    : "Write the first one, or loosen the filters on the left."
                }
              />
            </div>

            {activeFilters.length === 0 && view.total === 0 ? (
              <p className="mt-4 text-xs text-foreground-subtle">
                An empty workspace honestly has no notes yet — nothing here is filled in with
                samples.
              </p>
            ) : (
              <p className="mt-4 flex items-center gap-2 text-xs text-foreground-subtle">
                <Badge tone="neutral">{view.total} total</Badge>
                <Badge tone="neutral">{view.favorites} favourite</Badge>
              </p>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
