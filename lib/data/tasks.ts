import "server-only";

import {
  COLLECTIONS,
  TASK_PRIORITIES,
  TASK_STATUSES,
  type FileRecord,
  type Note,
  type Task,
  type TaskPriority,
  type TaskStatus,
} from "@/types/models";
import { getOwned, listOwned, type Page } from "@/lib/data/firestore";
import { parseTags, toNumber, zonedDayBounds } from "@/lib/utils";

/**
 * Firestore allows one inequality clause per query, and the task filters this
 * module serves (status AND priority AND due range) need several at once. The
 * honest way round it for a single-owner workspace is to read the collection
 * once per request and filter in code, so every number on screen describes the
 * whole list instead of the first page of one pre-chosen filter.
 *
 * `MAX_PAGES` is the ceiling on that: past it the read is marked `truncated` and
 * the UI says so rather than presenting a partial set as the truth.
 */
const PAGE_SIZE = 200;
const MAX_PAGES = 5;

export type TaskSet = { rows: Task[]; truncated: boolean };

export type DueWindow = "overdue" | "today" | "week" | "none";
export type TaskSort = "manual" | "due" | "priority" | "updated" | "created";

export type TaskFilters = {
  status?: TaskStatus | "all";
  /** A project id, or "none" for tasks that belong to no project. */
  projectId?: string | "none";
  priority?: TaskPriority | "all";
  tag?: string;
  q?: string;
  due?: DueWindow | "all";
  /** List order only; the board is always in `manual` (drag) order. */
  sort?: TaskSort;
};

export type TaskProgress = {
  total: number;
  completed: number;
  open: number;
  /** 0-100, rounded. Zero when there is nothing to measure. */
  percent: number;
  truncated: boolean;
};

export const COLUMN_LABELS: Record<TaskStatus, string> = {
  Backlog: "Backlog",
  ToDo: "To do",
  InProgress: "In progress",
  Review: "Review",
  Completed: "Completed",
};

export const TASK_STATUS_OPTIONS = TASK_STATUSES.map((status) => ({
  value: status,
  label: COLUMN_LABELS[status],
}));

export const TASK_PRIORITY_OPTIONS = TASK_PRIORITIES.map((priority) => ({
  value: priority,
  label: priority,
}));

const PRIORITY_RANK: Record<TaskPriority, number> = {
  Critical: 0,
  High: 1,
  Medium: 2,
  Low: 3,
};

/**
 * Documents can predate a field, and a missing array would crash a `.map` in
 * the page render. Reads normalise instead of assuming the writer was perfect.
 */
function normalizeTask(row: Task): Task {
  return {
    ...row,
    projectId: row.projectId ?? null,
    parentTaskId: row.parentTaskId ?? null,
    title: String(row.title ?? ""),
    description: String(row.description ?? ""),
    status: TASK_STATUSES.includes(row.status) ? row.status : "Backlog",
    priority: TASK_PRIORITIES.includes(row.priority) ? row.priority : "Medium",
    dueAt: row.dueAt ?? null,
    completedAt: row.completedAt ?? null,
    tags: parseTags(row.tags),
    fileIds: Array.isArray(row.fileIds) ? row.fileIds.map(String) : [],
    noteIds: Array.isArray(row.noteIds) ? row.noteIds.map(String) : [],
    sortOrder: toNumber(row.sortOrder, 0),
  };
}

/**
 * Manila-anchored instants. A task due at 09:00 in the owner's zone must not
 * count as "today" because the build server runs on UTC.
 */
export function dueBounds(): { todayStart: string; todayEnd: string; weekEnd: string; now: string } {
  const today = zonedDayBounds(0);
  return {
    todayStart: today.startIso,
    todayEnd: today.endIso,
    weekEnd: zonedDayBounds(6).endIso,
    now: new Date().toISOString(),
  };
}

/** Walks the collection until a short page says there is nothing left. */
export async function loadTasks(ownerId: string): Promise<TaskSet> {
  const rows: Task[] = [];
  let cursor: string | null = null;

  for (let page = 0; page < MAX_PAGES; page += 1) {
    const result: Page<Task> = await listOwned<Task>(COLLECTIONS.tasks, ownerId, {
      orderBy: "createdAt",
      limit: PAGE_SIZE,
      cursor,
    });
    rows.push(...result.rows.map(normalizeTask));
    cursor = result.nextCursor;
    if (!cursor) return { rows, truncated: false };
  }

  return { rows, truncated: true };
}

export async function getTask(ownerId: string, taskId: string): Promise<Task | null> {
  const row = await getOwned<Task>(COLLECTIONS.tasks, taskId, ownerId);
  return row ? normalizeTask(row) : null;
}

export function matchesQuery(task: Task, needle: string): boolean {
  const query = needle.trim().toLowerCase();
  if (!query) return true;
  return (
    task.title.toLowerCase().includes(query) ||
    task.description.toLowerCase().includes(query) ||
    task.tags.some((tag) => tag.includes(query))
  );
}

function matchesDue(task: Task, window: DueWindow, bounds: ReturnType<typeof dueBounds>): boolean {
  switch (window) {
    case "none":
      return !task.dueAt;
    case "overdue":
      return Boolean(task.dueAt) && task.dueAt! < bounds.todayStart && task.status !== "Completed";
    case "today":
      return Boolean(task.dueAt) && task.dueAt! >= bounds.todayStart && task.dueAt! <= bounds.todayEnd;
    case "week":
      return Boolean(task.dueAt) && task.dueAt! >= bounds.todayStart && task.dueAt! <= bounds.weekEnd;
  }
}

export function filterTasks(
  rows: Task[],
  filters: TaskFilters,
  bounds = dueBounds(),
): Task[] {
  const tag = (filters.tag ?? "").trim().toLowerCase();
  const status = filters.status && filters.status !== "all" ? filters.status : undefined;
  const priority = filters.priority && filters.priority !== "all" ? filters.priority : undefined;
  const due = filters.due && filters.due !== "all" ? filters.due : undefined;

  return rows.filter((task) => {
    if (status && task.status !== status) return false;
    if (priority && task.priority !== priority) return false;
    if (filters.projectId === "none" && task.projectId) return false;
    if (filters.projectId && filters.projectId !== "none" && task.projectId !== filters.projectId) {
      return false;
    }
    if (tag && !task.tags.includes(tag)) return false;
    if (due && !matchesDue(task, due, bounds)) return false;
    if (filters.q && !matchesQuery(task, filters.q)) return false;
    return true;
  });
}

/** `manual` is the board order: sortOrder, then the date the task appeared. */
export function sortTasks(rows: Task[], sort: TaskSort = "manual"): Task[] {
  const copy = [...rows];
  const stable = (a: Task, b: Task) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);

  switch (sort) {
    case "manual":
      return copy.sort((a, b) => a.sortOrder - b.sortOrder || stable(a, b));
    case "due":
      return copy.sort(
        (a, b) => (a.dueAt ?? "9999").localeCompare(b.dueAt ?? "9999") || stable(a, b),
      );
    case "priority":
      return copy.sort(
        (a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || stable(a, b),
      );
    case "updated":
      return copy.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || stable(a, b));
    case "created":
      return copy.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || stable(a, b));
  }
}

export type KanbanColumn = { status: TaskStatus; label: string; tasks: Task[] };

/**
 * Columns come back for every status, including empty ones: a board with a
 * missing column cannot receive a drag into it.
 */
export function kanbanColumns(rows: Task[]): KanbanColumn[] {
  return TASK_STATUSES.map((status) => ({
    status,
    label: COLUMN_LABELS[status],
    tasks: sortTasks(rows.filter((task) => task.status === status), "manual"),
  }));
}

export function taskProgress(rows: Task[], truncated = false): TaskProgress {
  const completed = rows.filter((task) => task.status === "Completed").length;
  return {
    total: rows.length,
    completed,
    open: rows.length - completed,
    percent: rows.length ? Math.round((completed / rows.length) * 100) : 0,
    truncated,
  };
}

export function isOverdue(task: Task, bounds = dueBounds()): boolean {
  return Boolean(task.dueAt) && task.dueAt! < bounds.todayStart && task.status !== "Completed";
}

export function subtasksOf(rows: Task[], parentId: string): Task[] {
  return sortTasks(
    rows.filter((task) => task.parentTaskId === parentId),
    "manual",
  );
}

/** Distinct tags with counts, most used first — the filter chips on the task list. */
export function tagFacets(rows: Task[]): Array<{ tag: string; count: number }> {
  const counts = new Map<string, number>();
  for (const task of rows) {
    for (const tag of task.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

export async function listTags(ownerId: string): Promise<Array<{ tag: string; count: number }>> {
  const { rows } = await loadTasks(ownerId);
  return tagFacets(rows);
}

/**
 * Candidate parents for the task form: open, top-level tasks, most recently
 * touched first, with the project name as context so two tasks with the same
 * title stay tellable apart.
 */
export function parentOptionsFrom(
  rows: Task[],
  projectTitles: Record<string, string>,
  excludeTaskId?: string,
  limit = 80,
): Array<{ id: string; title: string; context: string }> {
  return rows
    .filter((task) => task.id !== excludeTaskId && !task.parentTaskId && task.status !== "Completed")
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, limit)
    .map((task) => ({
      id: task.id,
      title: task.title,
      context: task.projectId ? (projectTitles[task.projectId] ?? "Unknown project") : "Unassigned",
    }));
}

/** The same options for callers that have not read the collection yet. */
export async function listParentOptions(
  ownerId: string,
  projectTitles: Record<string, string>,
  excludeTaskId?: string,
  limit = 80,
): Promise<Array<{ id: string; title: string; context: string }>> {
  const { rows } = await loadTasks(ownerId);
  return parentOptionsFrom(rows, projectTitles, excludeTaskId, limit);
}

/** The next manual position, so a new task lands at the end of its column. */
export function nextSortOrder(rows: Task[], status: TaskStatus): number {
  const inColumn = rows.filter((task) => task.status === status);
  return inColumn.reduce((max, task) => Math.max(max, task.sortOrder), -1) + 1;
}

export type TaskLinks = {
  files: FileRecord[];
  notes: Note[];
  missingFileIds: string[];
  missingNoteIds: string[];
};

/**
 * Linked records are read by id, so a task shows what it actually points at.
 * Ids whose document is gone are reported rather than silently dropped: the
 * detail page offers an unlink for them.
 */
export async function readTaskLinks(ownerId: string, task: Task): Promise<TaskLinks> {
  const files = await Promise.all(
    task.fileIds.map((id) => getOwned<FileRecord>(COLLECTIONS.files, id, ownerId)),
  );
  const notes = await Promise.all(
    task.noteIds.map((id) => getOwned<Note>(COLLECTIONS.notes, id, ownerId)),
  );

  return {
    files: files.filter((file): file is FileRecord => file !== null),
    notes: notes.filter((note): note is Note => note !== null),
    missingFileIds: task.fileIds.filter((_, index) => files[index] === null),
    missingNoteIds: task.noteIds.filter((_, index) => notes[index] === null),
  };
}

/** Pick lists for the link manager: the whole collection, most recent first. */
export async function listLinkableRecords(ownerId: string): Promise<{
  files: Array<{ id: string; label: string }>;
  notes: Array<{ id: string; label: string }>;
}> {
  const [filePage, notePage] = await Promise.all([
    listOwned<FileRecord>(COLLECTIONS.files, ownerId, {
      orderBy: "updatedAt",
      descending: true,
      limit: 100,
    }),
    listOwned<Note>(COLLECTIONS.notes, ownerId, {
      orderBy: "updatedAt",
      descending: true,
      limit: 100,
    }),
  ]);

  return {
    files: filePage.rows.map((file) => ({
      id: file.id,
      label: file.name || file.storagePath,
    })),
    notes: notePage.rows.map((note) => ({ id: note.id, label: note.title || "Untitled note" })),
  };
}

export type TaskFacets = {
  statuses: Record<TaskStatus, number>;
  priorities: Record<TaskPriority, number>;
  due: Record<DueWindow, number>;
  tags: Array<{ tag: string; count: number }>;
  projects: Array<{ id: string; title: string; count: number }>;
  unassigned: number;
};

export type TaskWorkspace = {
  /** Every task that matches the current filters, in the requested list order. */
  rows: Task[];
  /** The same filtered set shaped into columns for the board. */
  columns: Array<KanbanColumn>;
  projectTitles: Record<string, string>;
  subtaskCounts: Record<string, { done: number; total: number }>;
  /** Counters over the whole collection, so the tabs never disagree with each other. */
  progress: TaskProgress;
  overdueCount: number;
  /** Overdue ids inside the filtered set — what the board actually renders. */
  overdueIds: string[];
  facets: TaskFacets;
  filtersActive: boolean;
  truncated: boolean;
};

/**
 * The single read behind the tasks page. List view, board view, tab counters and
 * filter dropdown counts all come out of one collection read, so switching views
 * cannot present two different truths, and no second query is issued per facet.
 *
 * `projectTitles` is passed in rather than looked up here because
 * `lib/data/projects.ts` already imports this module.
 */
export async function getTaskWorkspace(
  ownerId: string,
  filters: TaskFilters,
  projectTitles: Record<string, string> = {},
): Promise<TaskWorkspace> {
  const bounds = dueBounds();
  const { rows, truncated } = await loadTasks(ownerId);
  const visible = filterTasks(rows, filters, bounds);

  const statuses = Object.fromEntries(TASK_STATUSES.map((status) => [status, 0])) as Record<
    TaskStatus,
    number
  >;
  const priorities = Object.fromEntries(TASK_PRIORITIES.map((p) => [p, 0])) as Record<
    TaskPriority,
    number
  >;
  const due: Record<DueWindow, number> = { overdue: 0, today: 0, week: 0, none: 0 };
  const projectCounts = new Map<string, number>();
  let unassigned = 0;

  const childrenByParent = new Map<string, Task[]>();
  for (const parent of rows) {
    if (!parent.parentTaskId) continue;
    const list = childrenByParent.get(parent.parentTaskId);
    if (list) list.push(parent);
    else childrenByParent.set(parent.parentTaskId, [parent]);
  }

  const subtaskCounts: Record<string, { done: number; total: number }> = {};
  for (const task of rows) {
    statuses[task.status] = (statuses[task.status] ?? 0) + 1;
    priorities[task.priority] = (priorities[task.priority] ?? 0) + 1;
    if (isOverdue(task, bounds)) due.overdue += 1;
    else if (matchesDue(task, "today", bounds)) due.today += 1;
    else if (matchesDue(task, "week", bounds)) due.week += 1;
    else if (!task.dueAt) due.none += 1;

    if (task.projectId) {
      projectCounts.set(task.projectId, (projectCounts.get(task.projectId) ?? 0) + 1);
    } else {
      unassigned += 1;
    }

    const children = childrenByParent.get(task.id);
    if (children) {
      subtaskCounts[task.id] = {
        total: children.length,
        done: children.filter((child) => child.status === "Completed").length,
      };
    }
  }

  const projects = [...projectCounts.entries()]
    .map(([id, count]) => ({ id, title: projectTitles[id] ?? "Unknown project", count }))
    .sort((a, b) => b.count - a.count || a.title.localeCompare(b.title));

  return {
    rows: sortTasks(visible, filters.sort),
    // Columns stay plain `Task` records; the board resolves names through
    // `projectTitles` so nothing serialised to the client carries a derived copy.
    columns: kanbanColumns(visible),
    projectTitles,
    subtaskCounts,
    progress: taskProgress(rows, truncated),
    overdueCount: due.overdue,
    overdueIds: visible.filter((task) => isOverdue(task, bounds)).map((task) => task.id),
    facets: { statuses, priorities, due, tags: tagFacets(rows), projects, unassigned },
    filtersActive: Boolean(
      (filters.status && filters.status !== "all") ||
        (filters.priority && filters.priority !== "all") ||
        filters.projectId ||
        filters.tag ||
        (filters.due && filters.due !== "all") ||
        filters.q,
    ),
    truncated,
  };
}

/** Tasks that are not children of another task — the rows a list view shows. */
export function topLevelTasks(rows: Task[]): Task[] {  const ids = new Set(rows.map((task) => task.id));
  return rows.filter((task) => !task.parentTaskId || !ids.has(task.parentTaskId));
}
