import "server-only";

import {
  COLLECTIONS,
  type FileRecord,
  type Note,
  type CalendarEvent,
  type Task,
  type Project,
} from "@/types/models";
import { countOwned, listOwned, sumOwned } from "@/lib/data/firestore";

import { getWorkspaceSettings } from "@/lib/data/settings";
import { zonedDayBounds } from "@/lib/utils";

export type WorkspaceSnapshot = {
  totals: {
    projects: number;
    tasks: number;
    notes: number;
    journal: number;
    resources: number;
    snippets: number;
    files: number;
    events: number;
  };
  storage: { usedBytes: number; quotaBytes: number; fileCount: number };
  dueSoon: Task[];
  overdue: Task[];
  upcoming: CalendarEvent[];
  recentNotes: Note[];
  recentFiles: FileRecord[];
  focusProjects: Project[];
};

function startOfTodayIso(): string {
  return zonedDayBounds(0).startIso;
}

function endOfHorizonIso(days: number): string {
  return zonedDayBounds(days).endIso;
}

/**
 * Every number here is a live read. Firestore only allows one inequality clause
 * per query, so "not completed" is applied in code after the `dueAt` range scan
 * rather than as a second `where`.
 */
export async function getWorkspaceSnapshot(ownerId: string): Promise<WorkspaceSnapshot> {
  const todayStart = startOfTodayIso();
  const horizon = endOfHorizonIso(7);

  const [
    projects,
    tasks,
    notes,
    journal,
    resources,
    snippets,
    files,
    events,
    storageUsed,
    settings,
    dueWindow,
    upcoming,
    recentNotes,
    recentFiles,
    activeProjects,
  ] = await Promise.all([
    countOwned(COLLECTIONS.projects, ownerId),
    countOwned(COLLECTIONS.tasks, ownerId),
    countOwned(COLLECTIONS.notes, ownerId),
    countOwned(COLLECTIONS.journal, ownerId),
    countOwned(COLLECTIONS.resources, ownerId),
    countOwned(COLLECTIONS.snippets, ownerId),
    countOwned(COLLECTIONS.files, ownerId),
    countOwned(COLLECTIONS.events, ownerId),
    sumOwned(COLLECTIONS.files, ownerId, "sizeBytes", [["archived", "==", false]]),
    getWorkspaceSettings(ownerId),
    listOwned<Task>(COLLECTIONS.tasks, ownerId, {
      where: [["dueAt", "<=", horizon]],
      orderBy: "dueAt",
      limit: 60,
    }),
    listOwned<CalendarEvent>(COLLECTIONS.events, ownerId, {
      where: [
        ["startAt", ">=", new Date().toISOString()],
        ["startAt", "<=", horizon],
      ],
      orderBy: "startAt",
      limit: 20,
    }),
    listOwned<Note>(COLLECTIONS.notes, ownerId, { orderBy: "updatedAt", descending: true, limit: 5 }),
    listOwned<FileRecord>(COLLECTIONS.files, ownerId, {
      where: [["archived", "==", false]],
      orderBy: "updatedAt",
      descending: true,
      limit: 5,
    }),
    listOwned<Project>(COLLECTIONS.projects, ownerId, {
      where: [["status", "in", ["Active", "Planning"]]],
      orderBy: "updatedAt",
      descending: true,
      limit: 4,
    }),
  ]);

  const open = dueWindow.rows.filter((task) => task.status !== "Completed");

  return {
    totals: { projects, tasks, notes, journal, resources, snippets, files, events },
    storage: { usedBytes: storageUsed, quotaBytes: settings.storageQuotaBytes, fileCount: files },
    dueSoon: open.filter((task) => task.dueAt && task.dueAt >= todayStart).slice(0, 6),
    overdue: open.filter((task) => task.dueAt && task.dueAt < todayStart).slice(0, 6),
    upcoming: upcoming.rows,
    recentNotes: recentNotes.rows,
    recentFiles: recentFiles.rows,
    focusProjects: activeProjects.rows,
  };
}
