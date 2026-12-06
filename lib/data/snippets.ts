import "server-only";

import type { Query } from "firebase-admin/firestore";
import { codeToHtml, bundledLanguages } from "shiki";
import { db } from "@/lib/firebase/admin";
import { getOwned, listOwned, type ListOptions, type Page } from "@/lib/data/firestore";
import {
  CODE_LANGUAGES,
  COLLECTIONS,
  type CodeLanguage,
  type Snippet,
} from "@/types/models";
import { parseTags } from "@/lib/utils";
import type { TagCount } from "@/lib/data/learning";

/**
 * Code Library reads. The filter chips report whole-collection counts, the list
 * and the search run over a bounded page set, and highlighting is cached so a
 * snippet that is opened twice does not pay for Shiki again.
 */

const BROWSE_LIMIT = 200;
const SCAN_CEILING = 1000;
const SCAN_MAX_PAGES = 5;

export type SnippetOrder = "recent" | "oldest" | "title";
export type SnippetFilter = {
  language?: CodeLanguage | null;
  categoryId?: string | null;
  tag?: string | null;
  favorite?: boolean | null;
  q?: string | null;
  order?: SnippetOrder;
  limit?: number;
};

/** Dark-first, matching the workspace surfaces. Shiki ships this theme. */
export const SHIKI_THEME = "github-dark";

const ORDER: Record<SnippetOrder, { orderBy: string; descending: boolean }> = {
  recent: { orderBy: "updatedAt", descending: true },
  oldest: { orderBy: "createdAt", descending: false },
  title: { orderBy: "title", descending: false },
};

/**
 * Shiki's bundle has no `git` grammar: a git snippet is commit/rebase text, so
 * it maps to the closest bundled scope. Anything that still cannot resolve is
 * rendered as escaped plain text instead of a guess.
 */
const SHIKI_LANGUAGE_ALIASES: Partial<Record<CodeLanguage, string>> = {
  git: "git-commit",
};

export function isCodeLanguage(value: unknown): value is CodeLanguage {
  return typeof value === "string" && (CODE_LANGUAGES as readonly string[]).includes(value);
}

export function readLanguageParam(value: string | string[] | undefined): CodeLanguage | null {
  const single = Array.isArray(value) ? value[0] : value;
  return isCodeLanguage(single) ? single : null;
}

export function readIdParam(value: string | string[] | undefined): string | null {
  const single = Array.isArray(value) ? value[0] : value;
  const trimmed = (single ?? "").trim();
  return trimmed || null;
}

export function readTagParam(value: string | string[] | undefined): string | null {
  const single = Array.isArray(value) ? value[0] : value;
  return parseTags(single)[0] ?? null;
}

export function readFavoriteParam(value: string | string[] | undefined): boolean | null {
  const single = Array.isArray(value) ? value[0] : value;
  if (single === "1" || single === "true") return true;
  if (single === "0" || single === "false") return false;
  return null;
}

const ORDERS: readonly SnippetOrder[] = ["recent", "oldest", "title"];

export function readOrderParam(value: string | string[] | undefined): SnippetOrder {
  const single = Array.isArray(value) ? value[0] : value;
  return ORDERS.includes(single as SnippetOrder) ? (single as SnippetOrder) : "recent";
}

export function readTextParam(value: string | string[] | undefined): string | null {
  const single = Array.isArray(value) ? value[0] : value;
  const trimmed = (single ?? "").trim();
  return trimmed ? trimmed.slice(0, 120) : null;
}

function equalityClauses(filter: SnippetFilter): NonNullable<ListOptions["where"]> {
  const where: NonNullable<ListOptions["where"]> = [];
  if (filter.language) where.push(["language", "==", filter.language]);
  if (filter.categoryId) where.push(["categoryId", "==", filter.categoryId]);
  if (typeof filter.favorite === "boolean") where.push(["favorite", "==", filter.favorite]);
  if (filter.tag) where.push(["tags", "array-contains", filter.tag]);
  return where;
}

/**
 * Search covers title, description and the code itself. Because Firestore takes
 * a single inequality clause and has no text index here, the match runs in code
 * over the newest `limit` documents; the chip counts stay whole-collection.
 */
function matchesSearch(snippet: Snippet, term: string): boolean {
  const haystack = [
    snippet.title,
    snippet.description,
    snippet.code,
    snippet.tags.join(" "),
  ]
    .join(" ")
    .toLowerCase();
  return term.split(/\s+/).filter(Boolean).every((word) => haystack.includes(word));
}

export async function listSnippets(
  ownerId: string,
  filter: SnippetFilter = {},
): Promise<Snippet[]> {
  const { orderBy, descending } = ORDER[filter.order ?? "recent"];
  const { rows } = await listOwned<Snippet>(COLLECTIONS.snippets, ownerId, {
    where: equalityClauses(filter),
    orderBy,
    descending,
    limit: Math.min(filter.limit ?? BROWSE_LIMIT, BROWSE_LIMIT),
  });

  const term = (filter.q ?? "").trim().toLowerCase();
  if (!term) return rows;
  return rows.filter((snippet) => matchesSearch(snippet, term));
}

async function countSnippets(ownerId: string, extra: Array<[string, unknown]> = []): Promise<number> {
  let query: Query = db().collection(COLLECTIONS.snippets).where("ownerId", "==", ownerId);
  for (const [field, value] of extra) {
    query = query.where(field, "==", value as never);
  }
  const snapshot = await query.count().get();
  return snapshot.data().count;
}

/** One aggregate count per language, so the chips report the real totals. */
export async function getSnippetLanguageCounts(
  ownerId: string,
): Promise<Array<{ language: CodeLanguage; count: number }>> {
  const entries = await Promise.all(
    CODE_LANGUAGES.map(async (language) => {
      const count = await countSnippets(ownerId, [["language", language]]);
      return { language, count };
    }),
  );
  return entries.sort((a, b) => b.count - a.count || a.language.localeCompare(b.language));
}

export async function countSnippetsOwned(ownerId: string): Promise<number> {
  return countSnippets(ownerId);
}

async function scanSnippets(ownerId: string): Promise<Snippet[]> {
  const collected: Snippet[] = [];
  let cursor: string | null = null;

  for (let page = 0; page < SCAN_MAX_PAGES; page += 1) {
    const result: Page<Snippet> = await listOwned<Snippet>(COLLECTIONS.snippets, ownerId, {
      orderBy: "updatedAt",
      descending: true,
      limit: BROWSE_LIMIT,
      cursor,
    });
    collected.push(...result.rows);
    if (!result.nextCursor || collected.length >= SCAN_CEILING) break;
    cursor = result.nextCursor;
  }

  return collected.slice(0, SCAN_CEILING);
}

/** Tag tallies come from at most the newest 1000 snippets. */
export async function listSnippetTags(ownerId: string): Promise<TagCount[]> {
  const rows = await scanSnippets(ownerId);
  const tally = new Map<string, number>();
  for (const snippet of rows) {
    for (const tag of parseTags(snippet.tags)) {
      tally.set(tag, (tally.get(tag) ?? 0) + 1);
    }
  }
  return [...tally.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

export async function getSnippet(ownerId: string, snippetId: string): Promise<Snippet | null> {
  return getOwned<Snippet>(COLLECTIONS.snippets, snippetId, ownerId);
}

/* ------------------------------------------------------------------ */
/* Highlighting                                                        */
/* ------------------------------------------------------------------ */

/**
 * Shiki is async and expensive relative to a page render, so results are kept in
 * a bounded module-level map keyed by language plus a hash of the code. Insertion
 * order is the eviction order: the oldest entry leaves when the cap is reached.
 */
const HIGHLIGHT_CACHE_LIMIT = 60;
const highlightCache = new Map<string, string | null>();

function hash32(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36);
}

function cacheKey(language: CodeLanguage, code: string): string {
  return `${language}:${code.length}:${hash32(code)}`;
}

function resolveLanguage(language: CodeLanguage): string | null {
  const candidate = SHIKI_LANGUAGE_ALIASES[language] ?? language;
  const known = bundledLanguages as unknown as Record<string, unknown>;
  return known[candidate] ? candidate : null;
}

/**
 * Returns Shiki's own HTML, or null when the language cannot be highlighted. A
 * null result is the caller's signal to render the code as plain React text,
 * which React escapes — no un-highlighted user input ever reaches innerHTML.
 */
export async function highlightCode(
  code: string,
  language: CodeLanguage,
): Promise<string | null> {
  if (!code.trim()) return null;
  const resolved = resolveLanguage(language);
  if (!resolved) return null;

  const key = cacheKey(language, code);
  if (highlightCache.has(key)) return highlightCache.get(key) ?? null;

  let html: string | null = null;
  try {
    html = await codeToHtml(code, { lang: resolved, theme: SHIKI_THEME });
  } catch (error) {
    console.error("[snippets] highlight failed", language, error);
    html = null;
  }

  if (highlightCache.size >= HIGHLIGHT_CACHE_LIMIT) {
    const oldest = highlightCache.keys().next().value;
    if (oldest !== undefined) highlightCache.delete(oldest);
  }
  highlightCache.set(key, html);
  return html;
}
