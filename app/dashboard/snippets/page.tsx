import { Suspense } from "react";
import Link from "next/link";
import { Code2, Plus } from "lucide-react";
import { requireOwner } from "@/lib/auth/dal";
import { categoryNameMap, listCategories } from "@/lib/data/categories";
import {
  countSnippetsOwned,
  getSnippetLanguageCounts,
  listSnippets,
  listSnippetTags,
  readFavoriteParam,
  readIdParam,
  readLanguageParam,
  readOrderParam,
  readTagParam,
  type SnippetFilter,
} from "@/lib/data/snippets";
import { buttonClasses } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/surface";
import { EmptyState, ErrorState } from "@/components/ui/status";
import { SnippetCard, type SnippetCardData } from "@/components/snippets/snippet-card";
import { SnippetFilters } from "@/components/snippets/snippet-filters";
import { truncate } from "@/lib/utils";
import { COLLECTIONS, type Snippet } from "@/types/models";

export const metadata = { title: "Code Library" };

type SearchParams = Record<string, string | string[] | undefined>;

function readText(value: string | string[] | undefined): string | null {
  const single = Array.isArray(value) ? value[0] : value;
  const trimmed = (single ?? "").trim();
  return trimmed ? truncate(trimmed, 120) : null;
}

/** A short, fixed slice of the stored text for the row — never the whole file. */
function previewOf(code: string): string {
  return truncate(code.split("\n", 6).join("\n").trim(), 220);
}

export default async function CodeLibraryPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const owner = await requireOwner();
  const query = await searchParams;

  const filter: SnippetFilter = {
    language: readLanguageParam(query.language),
    categoryId: readIdParam(query.category),
    tag: readTagParam(query.tag),
    favorite: readFavoriteParam(query.favorite),
    q: readText(query.q),
    order: readOrderParam(query.order),
  };

  let snippets: Snippet[] | null = null;
  let languages: Awaited<ReturnType<typeof getSnippetLanguageCounts>> | null = null;
  let total: number | null = null;
  try {
    [snippets, languages, total] = await Promise.all([
      listSnippets(owner.uid, filter),
      getSnippetLanguageCounts(owner.uid),
      countSnippetsOwned(owner.uid),
    ]);
  } catch (error) {
    console.error(`[snippets] ${COLLECTIONS.snippets} read failed`, error);
  }

  // These only widen or narrow the choices on offer, so a failure degrades to an
  // empty panel rather than hiding the snippets the owner can see.
  const [tags, categories, names] = await Promise.all([
    listSnippetTags(owner.uid).catch(() => []),
    listCategories(owner.uid, "snippet").catch(() => []),
    categoryNameMap(owner.uid).catch(() => ({}) as Record<string, string>),
  ]);

  const categoryOptions = categories.map((category) => ({
    value: category.id,
    label: category.name,
  }));
  const isFiltered = Boolean(
    filter.language || filter.categoryId || filter.tag || filter.favorite || filter.q,
  );

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title="Code Library"
        description="Snippets worth keeping: migrations, one-liners, the config you re-derive every other month. Stored as text, highlighted at render, never executed."
        actions={
          <Link href="/dashboard/snippets/new" className={buttonClasses("primary", "sm")}>
            <Plus className="size-4" aria-hidden />
            New snippet
          </Link>
        }
      />

      {snippets === null || languages === null || total === null ? (
        <ErrorState
          className="mt-6"
          title="The Code Library could not be read"
          message="Firestore is unreachable or the workspace backend is not configured. Nothing was changed."
          action={
            <Link href="/dashboard/snippets" className={buttonClasses("secondary", "sm")}>
              Try again
            </Link>
          }
        />
      ) : (
        <>
          <div className="mt-6">
            <Suspense fallback={<div className="h-16 rounded-md border border-border bg-surface" />}>
              <SnippetFilters
                categories={categoryOptions}
                tags={tags}
                languages={languages}
                total={total}
              />
            </Suspense>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <p aria-live="polite" className="text-sm text-foreground-muted">
              {filter.q
                ? `${snippets.length} match${snippets.length === 1 ? "" : "es"} for “${truncate(filter.q, 40)}”`
                : `${snippets.length} snippet${snippets.length === 1 ? "" : "s"}${
                    filter.language ? ` in ${filter.language}` : ""
                  }${filter.favorite ? " · favourites only" : ""}${
                    filter.categoryId && names[filter.categoryId]
                      ? ` · ${names[filter.categoryId]}`
                      : ""
                  }${filter.tag ? ` · #${filter.tag}` : ""}`}
            </p>
            {filter.q ? (
              <p className="text-xs text-foreground-subtle">
                Text search covers the 200 most recently touched snippets.
              </p>
            ) : null}
          </div>

          {snippets.length === 0 ? (
            <div className="mt-4">
              {total === 0 ? (
                <EmptyState
                  icon={Code2}
                  title="The library is empty"
                  description="Save the code you keep pasting back out of old chats. Titles, language and tags make it findable later."
                  action={
                    <Link
                      href="/dashboard/snippets/new"
                      className={buttonClasses("secondary", "sm")}
                    >
                      Add your first snippet
                    </Link>
                  }
                />
              ) : (
                <EmptyState
                  icon={Code2}
                  title="No snippets match these filters"
                  description="Nothing under that language, tag, category or search term. Clear the filters to see everything again."
                  action={
                    <Link
                      href="/dashboard/snippets"
                      className={buttonClasses("secondary", "sm")}
                    >
                      Clear filters
                    </Link>
                  }
                />
              )}
            </div>
          ) : (
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {snippets.map((snippet) => {
                const row: SnippetCardData = {
                  id: snippet.id,
                  title: snippet.title,
                  language: snippet.language,
                  description: snippet.description,
                  tags: snippet.tags,
                  favorite: snippet.favorite,
                  updatedAt: snippet.updatedAt,
                  preview: previewOf(snippet.code),
                };
                return (
                  <SnippetCard
                    key={snippet.id}
                    snippet={row}
                    categoryName={snippet.categoryId ? (names[snippet.categoryId] ?? null) : null}
                  />
                );
              })}
            </ul>
          )}

          <p className="mt-8 text-xs text-foreground-subtle">
            {isFiltered
              ? "Filters live in the URL, so a saved view can be re-opened later."
              : `${total} snippet${total === 1 ? "" : "s"} stored in total.`}{" "}
            Highlighting runs through Shiki on the server; nothing here is executed.
          </p>
        </>
      )}
    </div>
  );
}
