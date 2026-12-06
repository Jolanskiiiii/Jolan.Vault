import "server-only";

import { db } from "@/lib/firebase/admin";
import { getOwned, listOwned, type Page } from "@/lib/data/firestore";
import { plainText } from "@/lib/utils";
import {
  COLLECTIONS,
  type FileRecord,
  type Note,
  type Project,
  type Task,
} from "@/types/models";

/**
 * Notes are read through the owner-scoped helpers in `lib/data/firestore`, so
 * every query here is already filtered to one workspace and one page.
 *
 * Index note: Firestore serves `ownerId ==` plus an ordering on a different
 * field from a composite index, which the console offers to create the first
 * time a query needs it. The shapes below are deliberately few — one per sort
 * field, plus one per single extra filter — so the workspace needs a handful of
 * suggested indexes rather than a cartesian product of them.
 */

export const NOTES_PAGE_SIZE = 20;

/**
 * There is no full-text index on Firestore, so search reads a bounded set of the
 * most recently edited notes and matches in code. The bound is surfaced in the
 * UI rather than presented as a complete result set.
 */
export const NOTE_SEARCH_SCAN = 150;

/** Tag chips come from a recent window too; a workspace-wide tag scan is not worth one request. */
export const NOTE_TAG_SCAN = 200;

export const NOTE_LINKED_TASK_SCAN = 40;
export const NOTE_LINKED_FILE_LIMIT = 12;

export type NoteSort = "updated" | "created" | "title";

/**
 * `title` sorts the way Firestore stores strings, so uppercase names land before
 * lowercase ones. It is still the honest label for what the list does.
 */
export const NOTE_SORTS: Record<NoteSort, { field: string; descending: boolean; label: string }> = {
  updated: { field: "updatedAt", descending: true, label: "Recently edited" },
  created: { field: "createdAt", descending: true, label: "Recently created" },
  title: { field: "title", descending: false, label: "Title A–Z" },
};

export type NoteFilters = {
  sort: NoteSort;
  categoryId?: string | null;
  tag?: string | null;
  favorite?: boolean;
  projectId?: string | null;
  cursor?: string | null;
  limit?: number;
};

/**
 * `html` is stored for editor round-tripping only. Nothing renders it, so it is
 * dropped from every list payload that reaches the browser.
 */
export type NoteListItem = Omit<Note, "html"> & { excerpt: string };

/**
 * Both reads return this shape. A plain listing is complete (the cursor reaches
 * the end), so it reports `scanned: null` and `coveredEverything: true`; a search
 * replaces them with what its bounded window actually inspected.
 */
export type NotePage = Page<NoteListItem> & {
  scanned: number | null;
  coveredEverything: boolean;
};

export type NoteSearchResult = NotePage & {
  /** How many notes the scan actually looked at. */
  scanned: number;
  /** False when the scan window was filled, so older notes were not examined. */
  coveredEverything: boolean;
};

export type NoteLinks = {
  project: Pick<Project, "id" | "title" | "status"> | null;
  tasks: Array<Pick<Task, "id" | "title" | "status">>;
  files: Array<Pick<FileRecord, "id" | "name" | "sizeBytes">>;
};

export function toNoteListItem(note: Note): NoteListItem {
  const { html, ...rest } = note;
  return { ...rest, excerpt: plainText(html || note.markdown, 180) };
}

function buildWhere(filters: NoteFilters): Array<[string, "==" | "array-contains", unknown]> {
  const where: Array<[string, "==" | "array-contains", unknown]> = [];
  if (filters.categoryId) where.push(["categoryId", "==", filters.categoryId]);
  if (filters.projectId) where.push(["projectId", "==", filters.projectId]);
  if (filters.tag) where.push(["tags", "array-contains", filters.tag]);
  // Firestore counts `!=` as an inequality, so "not favourited" is never a query.
  if (filters.favorite) where.push(["favorite", "==", true]);
  return where;
}

/** One filter shape per query: the rest are applied in code by `filterInCode`. */
export async function listNotes(
  ownerId: string,
  filters: NoteFilters = { sort: "updated" },
): Promise<NotePage> {
  const sort = NOTE_SORTS[filters.sort] ?? NOTE_SORTS.updated;
  const page = await listOwned<Note>(COLLECTIONS.notes, ownerId, {
    where: buildWhere(filters),
    orderBy: sort.field,
    descending: sort.descending,
    limit: filters.limit ?? NOTES_PAGE_SIZE,
    cursor: filters.cursor,
  });

  return {
    rows: page.rows.map(toNoteListItem),
    nextCursor: page.nextCursor,
    scanned: null,
    coveredEverything: true,
  };
}

function matchesQuery(note: Note, needle: string): boolean {
  if (note.title.toLowerCase().includes(needle)) return true;
  if (note.markdown.toLowerCase().includes(needle)) return true;
  return note.tags.some((tag) => tag.includes(needle));
}

function passesFilters(note: Note, filters: NoteFilters): boolean {
  if (filters.categoryId && note.categoryId !== filters.categoryId) return false;
  if (filters.projectId && note.projectId !== filters.projectId) return false;
  if (filters.favorite && !note.favorite) return false;
  if (filters.tag && !note.tags.includes(filters.tag)) return false;
  return true;
}

/**
 * Search is a filtered read of a bounded recent set, not an index lookup. The
 * result carries `coveredEverything` so the page can say so out loud.
 */
export async function searchNotes(
  ownerId: string,
  query: string,
  filters: NoteFilters = { sort: "updated" },
): Promise<NoteSearchResult> {
  const needle = query.trim().toLowerCase();
  if (!needle) return { rows: [], nextCursor: null, scanned: 0, coveredEverything: true };

  const page = await listOwned<Note>(COLLECTIONS.notes, ownerId, {
    orderBy: "updatedAt",
    descending: true,
    limit: NOTE_SEARCH_SCAN,
  });

  const rows = page.rows
    .filter((note) => passesFilters(note, filters) && matchesQuery(note, needle))
    .map(toNoteListItem);

  return {
    rows,
    nextCursor: null,
    scanned: page.rows.length,
    coveredEverything: page.rows.length < NOTE_SEARCH_SCAN,
  };
}

export async function getNote(ownerId: string, noteId: string): Promise<Note | null> {
  return getOwned<Note>(COLLECTIONS.notes, noteId, ownerId);
}

export async function countAllNotes(ownerId: string): Promise<number> {
  const snapshot = await db()
    .collection(COLLECTIONS.notes)
    .where("ownerId", "==", ownerId)
    .count()
    .get();
  return snapshot.data().count;
}

export async function countFavoriteNotes(ownerId: string): Promise<number> {
  const snapshot = await db()
    .collection(COLLECTIONS.notes)
    .where("ownerId", "==", ownerId)
    .where("favorite", "==", true)
    .count()
    .get();
  return snapshot.data().count;
}

export type NoteTagCount = { tag: string; count: number };

/** Tag chips are aggregated from the recent window, newest edits first. */
export async function listNoteTags(ownerId: string, limit = 24): Promise<NoteTagCount[]> {
  const { rows } = await listOwned<Note>(COLLECTIONS.notes, ownerId, {
    orderBy: "updatedAt",
    descending: true,
    limit: NOTE_TAG_SCAN,
  });

  const counts = new Map<string, number>();
  for (const note of rows) {
    for (const tag of note.tags ?? []) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }

  return [...counts.entries()]
    .sort((a, b) => (b[1] - a[1]) || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([tag, count]) => ({ tag, count }));
}

/**
 * Notes point at projects, which belong to another module's data file, so the
 * read goes straight to the collection through the shared helper instead of
 * importing across module boundaries.
 */
export async function listProjectOptions(
  ownerId: string,
): Promise<Array<Pick<Project, "id" | "title">>> {
  const { rows } = await listOwned<Project>(COLLECTIONS.projects, ownerId, {
    orderBy: "updatedAt",
    descending: true,
    limit: 100,
  });
  return rows.map((project) => ({ id: project.id, title: project.title }));
}

/**
 * A note has no file column, so "attached files" means the files on the tasks
 * that reference this note. That is a relationship the data model actually
 * stores, rather than an invented one.
 */
export async function getNoteLinks(ownerId: string, note: Note): Promise<NoteLinks> {
  const [project, taskPage] = await Promise.all([
    note.projectId ? getOwned<Project>(COLLECTIONS.projects, note.projectId, ownerId) : null,
    listOwned<Task>(COLLECTIONS.tasks, ownerId, {
      where: [["noteIds", "array-contains", note.id]],
      orderBy: "createdAt",
      descending: true,
      limit: NOTE_LINKED_TASK_SCAN,
    }),
  ]);

  const tasks = taskPage.rows.map((task) => ({
    id: task.id,
    title: task.title,
    status: task.status,
  }));

  const fileIds = [...new Set(taskPage.rows.flatMap((task) => task.fileIds ?? []))].slice(
    0,
    NOTE_LINKED_FILE_LIMIT,
  );

  const files = (
    await Promise.all(
      fileIds.map((fileId) => getOwned<FileRecord>(COLLECTIONS.files, fileId, ownerId)),
    )
  )
    .filter((file): file is FileRecord => Boolean(file))
    .map((file) => ({ id: file.id, name: file.name, sizeBytes: file.sizeBytes }));

  return {
    project: project ? { id: project.id, title: project.title, status: project.status } : null,
    tasks,
    files,
  };
}
