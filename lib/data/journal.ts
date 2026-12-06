import "server-only";

import { db } from "@/lib/firebase/admin";
import { getOwned, listOwned, type Page } from "@/lib/data/firestore";
import { plainText, zonedDayBounds } from "@/lib/utils";
import { COLLECTIONS, type JournalEntry } from "@/types/models";

/**
 * One entry per Asia/Manila day, enforced by the document id rather than by a
 * check that can race: `journalDocId` is deterministic, so writing the same day
 * twice writes the same document. The uid is part of the id so two workspaces
 * can never collide on a date.
 */
export function journalDocId(ownerId: string, entryDate: string): string {
  return `${ownerId}_${entryDate}`;
}

export const JOURNAL_PAGE_SIZE = 12;

/** Same trade as notes: no full-text index, so search reads a bounded recent window. */
export const JOURNAL_SEARCH_SCAN = 150;

/** How many entries the streak scan walks back. A streak longer than this reports as capped. */
export const JOURNAL_STREAK_SCAN = 200;

export type JournalListItem = Omit<JournalEntry, "html"> & { excerpt: string };

export type JournalStats = {
  totalEntries: number;
  currentStreak: number;
  longestStreak: number;
  /** True when the streak may continue past the window that was read. */
  streakCapped: boolean;
  entriesThisMonth: number;
};

export type JournalDay = { entryId: string; hasContent: boolean };

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

export function isDayKey(value: string): boolean {
  if (!DAY_KEY.test(value)) return false;
  return !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
}

export function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/** Month bounds as `entryDate` day keys — lexicographic order matches calendar order. */
export function monthDayBounds(year: number, month: number): { start: string; end: string } {
  const clampedMonth = Math.min(12, Math.max(1, month));
  const lastDay = new Date(Date.UTC(year, clampedMonth, 0)).getUTCDate();
  return {
    start: `${year}-${pad2(clampedMonth)}-01`,
    end: `${year}-${pad2(clampedMonth)}-${pad2(lastDay)}`,
  };
}

export function todayKey(): string {
  return zonedDayBounds().key;
}

function addDays(key: string, days: number): string {
  const date = new Date(`${key}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export type CalendarCell = { key: string; day: number; inMonth: boolean };

/**
 * A Sunday-first grid covering the whole month, padded with the neighbouring
 * days so every week keeps seven cells.
 */
export function buildMonthGrid(year: number, month: number): CalendarCell[][] {
  const clampedMonth = Math.min(12, Math.max(1, month));
  const first = new Date(Date.UTC(year, clampedMonth - 1, 1));
  const lead = first.getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, clampedMonth, 0)).getUTCDate();

  const cells: CalendarCell[] = [];
  for (let offset = -lead; offset < daysInMonth; offset += 1) {
    const date = new Date(Date.UTC(year, clampedMonth - 1, 1 + offset));
    const key = date.toISOString().slice(0, 10);
    cells.push({ key, day: date.getUTCDate(), inMonth: date.getUTCMonth() === clampedMonth - 1 });
  }
  while (cells.length % 7 !== 0) {
    const last = cells[cells.length - 1];
    const date = new Date(`${last.key}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + 1);
    const key = date.toISOString().slice(0, 10);
    cells.push({ key, day: date.getUTCDate(), inMonth: date.getUTCMonth() === clampedMonth - 1 });
  }

  const weeks: CalendarCell[][] = [];
  for (let index = 0; index < cells.length; index += 7) weeks.push(cells.slice(index, index + 7));
  return weeks;
}

export function toJournalListItem(entry: JournalEntry): JournalListItem {
  const { html, ...rest } = entry;
  return { ...rest, excerpt: plainText(html || entry.markdown, 180) };
}

export async function listEntries(
  ownerId: string,
  options: {
    year?: number;
    month?: number;
    cursor?: string | null;
    limit?: number;
  } = {},
): Promise<Page<JournalListItem>> {
  // Two range clauses on the same field are one inequality for Firestore, which
  // is what makes a month window a single query. Mixing in a second ranged field
  // is not allowed, so any further narrowing happens in code.
  const where: Array<[string, ">=" | "<=", unknown]> = [];
  const ranged =
    typeof options.year === "number" && typeof options.month === "number"
      ? monthDayBounds(options.year, options.month)
      : null;

  if (ranged) {
    where.push(["entryDate", ">=", ranged.start], ["entryDate", "<=", ranged.end]);
  }

  const page = await listOwned<JournalEntry>(COLLECTIONS.journal, ownerId, {
    where,
    orderBy: "entryDate",
    descending: true,
    limit: options.limit ?? JOURNAL_PAGE_SIZE,
    cursor: options.cursor,
  });

  return { rows: page.rows.map(toJournalListItem), nextCursor: page.nextCursor };
}

export async function getEntry(ownerId: string, entryId: string): Promise<JournalEntry | null> {
  return getOwned<JournalEntry>(COLLECTIONS.journal, entryId, ownerId);
}

export async function getEntryForDate(
  ownerId: string,
  entryDate: string,
): Promise<JournalEntry | null> {
  if (!isDayKey(entryDate)) return null;
  return getOwned<JournalEntry>(COLLECTIONS.journal, journalDocId(ownerId, entryDate), ownerId);
}

/**
 * "Get or build": an unwritten day returns an in-memory shape with empty
 * timestamps instead of creating a document during a render. The record only
 * exists once the owner saves it.
 */
export function buildEntryForDate(ownerId: string, entryDate: string): JournalEntry {
  const key = isDayKey(entryDate) ? entryDate : todayKey();
  return {
    id: journalDocId(ownerId, key),
    ownerId,
    entryDate: key,
    title: "",
    html: "",
    markdown: "",
    tags: [],
    mood: null,
    createdAt: "",
    updatedAt: "",
  };
}

export async function resolveEntryForDate(
  ownerId: string,
  entryDate: string,
): Promise<{ entry: JournalEntry; exists: boolean }> {
  const existing = await getEntryForDate(ownerId, entryDate);
  if (existing) return { entry: existing, exists: true };
  return { entry: buildEntryForDate(ownerId, entryDate), exists: false };
}

/** Map of day key → entry, for the calendar strip. */
export async function listEntryDays(
  ownerId: string,
  year: number,
  month: number,
): Promise<Record<string, JournalDay>> {
  const bounds = monthDayBounds(year, month);
  const { rows } = await listOwned<JournalEntry>(COLLECTIONS.journal, ownerId, {
    where: [["entryDate", ">=", bounds.start], ["entryDate", "<=", bounds.end]],
    orderBy: "entryDate",
    limit: 62,
  });

  const days: Record<string, JournalDay> = {};
  for (const entry of rows) {
    if (!isDayKey(entry.entryDate)) continue;
    days[entry.entryDate] = {
      entryId: entry.id,
      hasContent: Boolean(entry.markdown.trim() || entry.title.trim()),
    };
  }
  return days;
}

/**
 * Streaks are derived from stored `entryDate` values only. Nothing is inferred
 * from the total count, and `streakCapped` says when the window was too small to
 * be certain.
 */
export async function getJournalStats(ownerId: string): Promise<JournalStats> {
  const today = todayKey();
  const monthBounds = monthDayBounds(Number(today.slice(0, 4)), Number(today.slice(5, 7)));

  const [countSnapshot, monthCount, page] = await Promise.all([
    db().collection(COLLECTIONS.journal).where("ownerId", "==", ownerId).count().get(),
    db()
      .collection(COLLECTIONS.journal)
      .where("ownerId", "==", ownerId)
      .where("entryDate", ">=", monthBounds.start)
      .where("entryDate", "<=", monthBounds.end)
      .count()
      .get(),
    listOwned<JournalEntry>(COLLECTIONS.journal, ownerId, {
      orderBy: "entryDate",
      descending: true,
      limit: JOURNAL_STREAK_SCAN,
    }),
  ]);

  const days = new Set(
    page.rows.filter((entry) => isDayKey(entry.entryDate)).map((entry) => entry.entryDate),
  );

  let currentStreak = 0;
  let cursor = days.has(today) ? today : addDays(today, -1);
  // A day only breaks the streak once it is fully behind us.
  if (!days.has(cursor)) cursor = today;
  while (days.has(cursor)) {
    currentStreak += 1;
    cursor = addDays(cursor, -1);
  }

  const sorted = [...days].sort();
  let longestStreak = 0;
  let run = 0;
  let previous: string | null = null;
  for (const day of sorted) {
    run = previous && addDays(previous, 1) === day ? run + 1 : 1;
    longestStreak = Math.max(longestStreak, run);
    previous = day;
  }

  return {
    totalEntries: countSnapshot.data().count,
    currentStreak,
    longestStreak,
    streakCapped: page.rows.length >= JOURNAL_STREAK_SCAN,
    entriesThisMonth: monthCount.data().count,
  };
}

export type JournalSearchResult = Page<JournalListItem> & {
  scanned: number;
  coveredEverything: boolean;
};

export async function searchEntries(
  ownerId: string,
  query: string,
  options: { tag?: string | null } = {},
): Promise<JournalSearchResult> {
  const needle = query.trim().toLowerCase();
  if (!needle) return { rows: [], nextCursor: null, scanned: 0, coveredEverything: true };

  const page = await listOwned<JournalEntry>(COLLECTIONS.journal, ownerId, {
    orderBy: "entryDate",
    descending: true,
    limit: JOURNAL_SEARCH_SCAN,
  });

  const rows = page.rows
    .filter((entry) => {
      if (options.tag && !(entry.tags ?? []).includes(options.tag)) return false;
      return (
        entry.title.toLowerCase().includes(needle) ||
        entry.markdown.toLowerCase().includes(needle) ||
        (entry.tags ?? []).some((tag) => tag.includes(needle))
      );
    })
    .map(toJournalListItem);

  return {
    rows,
    nextCursor: null,
    scanned: page.rows.length,
    coveredEverything: page.rows.length < JOURNAL_SEARCH_SCAN,
  };
}

export async function countJournalEntries(ownerId: string): Promise<number> {
  const snapshot = await db()
    .collection(COLLECTIONS.journal)
    .where("ownerId", "==", ownerId)
    .count()
    .get();
  return snapshot.data().count;
}
