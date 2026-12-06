"use client";

import { useEffect, useId, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { Route } from "next";
import { Search, X } from "lucide-react";
import { Select } from "@/components/ui/form";
import { cn } from "@/lib/utils";
import { languageLabel } from "@/components/snippets/language-labels";
import type { CodeLanguage } from "@/types/models";

export type LanguageCount = { language: CodeLanguage; count: number };

const SEARCH_DEBOUNCE_MS = 350;

/**
 * Code Library filters, all of them written into the URL: language chips, tags,
 * category, favourites, sort and search. Chips only appear for languages that
 * actually have snippets, so a filter that can return nothing is never offered.
 */
export function SnippetFilters({
  categories,
  tags,
  languages,
  total,
}: {
  categories: Array<{ value: string; label: string }>;
  tags: Array<{ tag: string; count: number }>;
  languages: LanguageCount[];
  total: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const activeLanguage = params.get("language") ?? "";
  const activeCategory = params.get("category") ?? "";
  const activeTag = params.get("tag") ?? "";
  const activeOrder = params.get("order") ?? "recent";
  const favoriteOnly = params.get("favorite") === "1";
  const urlQuery = params.get("q") ?? "";

  const [term, setTerm] = useState(urlQuery);
  const [syncedQuery, setSyncedQuery] = useState(urlQuery);
  const searchId = useId();
  const skipFirst = useRef(true);

  // The URL owns the query: back, forward and "clear all" all rewrite it.
  if (syncedQuery !== urlQuery) {
    setSyncedQuery(urlQuery);
    setTerm(urlQuery);
  }

  function apply(patch: Record<string, string | null>) {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(patch)) {
      if (value === null || value === "") next.delete(key);
      else next.set(key, value);
    }
    const query = next.toString();
    router.replace((query ? `${pathname}?${query}` : pathname) as Route, { scroll: false });
  }

  useEffect(() => {
    if (skipFirst.current) {
      skipFirst.current = false;
      return;
    }
    if (term === urlQuery) return;
    const timer = setTimeout(() => apply({ q: term }), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
    // The debounced call needs the query string as it is when the timer fires, and
    // `apply` closes over exactly that. Adding it to the deps would cancel the
    // timer on every keystroke instead of after a pause.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [term]);

  const populated = languages.filter((entry) => entry.count > 0);
  const hasFilters = Boolean(
    activeLanguage || activeCategory || activeTag || favoriteOnly || urlQuery,
  );

  return (
    <section
      aria-label="Filter snippets"
      className="flex flex-col gap-4 rounded-md border border-border bg-surface px-4 py-4"
    >
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[15rem] flex-1">
          <label htmlFor={searchId} className="text-xs font-medium tracking-wide text-foreground-muted">
            Search
          </label>
          <div className="relative mt-1.5">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-foreground-subtle"
              aria-hidden
            />
            <input
              id={searchId}
              type="search"
              value={term}
              onChange={(event) => setTerm(event.target.value)}
              placeholder="Title, note or code"
              className={cn(
                "w-full rounded-sm border border-border bg-surface py-2 pl-9 pr-9 text-sm text-foreground",
                "placeholder:text-foreground-subtle focus-visible:outline-2 focus-visible:outline-offset-1",
              )}
            />
            {term ? (
              <button
                type="button"
                onClick={() => {
                  setTerm("");
                  apply({ q: null });
                }}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-sm p-1 text-foreground-subtle hover:text-foreground"
              >
                <X className="size-3.5" aria-hidden />
              </button>
            ) : null}
          </div>
        </div>

        <div className="w-full sm:w-52">
          <Select
            label="Category"
            options={[{ value: "", label: "All categories" }, ...categories]}
            value={activeCategory}
            onChange={(event) => apply({ category: event.target.value })}
            disabled={categories.length === 0}
          />
        </div>

        <div className="w-full sm:w-44">
          <Select
            label="Sort"
            options={[
              { value: "recent", label: "Recently updated" },
              { value: "oldest", label: "Oldest first" },
              { value: "title", label: "Title A–Z" },
            ]}
            value={activeOrder}
            onChange={(event) => apply({ order: event.target.value })}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="eyebrow mr-1">Language</span>
        <FilterChip label="All" count={total} active={!activeLanguage} onSelect={() => apply({ language: null })} />
        {populated.map(({ language, count }) => (
          <FilterChip
            key={language}
            label={languageLabel(language)}
            count={count}
            active={activeLanguage === language}
            onSelect={() => apply({ language: activeLanguage === language ? null : language })}
          />
        ))}
        <FilterChip
          label="Favourites"
          active={favoriteOnly}
          onSelect={() => apply({ favorite: favoriteOnly ? null : "1" })}
        />
        {hasFilters ? (
          <button
            type="button"
            onClick={() => router.replace(pathname as Route, { scroll: false })}
            className="ml-auto rounded-sm px-2 py-1 text-xs text-foreground-muted underline-offset-2 hover:text-foreground hover:underline"
          >
            Clear filters
          </button>
        ) : null}
      </div>

      {tags.length ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="eyebrow mr-1">Tags</span>
          {tags.slice(0, 16).map(({ tag, count }) => (
            <FilterChip
              key={tag}
              label={`#${tag}`}
              count={count}
              active={activeTag === tag}
              onSelect={() => apply({ tag: activeTag === tag ? null : tag })}
            />
          ))}
        </div>
      ) : null}
    </section>
  );
}

function FilterChip({
  label,
  count,
  active,
  onSelect,
}: {
  label: string;
  count?: number;
  active: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={active}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-sm border px-2.5 py-1 text-xs transition-colors duration-150",
        active
          ? "border-accent/45 bg-accent/12 text-accent"
          : "border-border bg-surface text-foreground-muted hover:bg-surface-hover hover:text-foreground",
      )}
    >
      {label}
      {typeof count === "number" ? (
        <span className={cn("font-mono tabular-nums", active ? "text-accent" : "text-foreground-subtle")}>
          {count}
        </span>
      ) : null}
    </button>
  );
}
