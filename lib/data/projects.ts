import "server-only";

import {
  COLLECTIONS,
  PROJECT_STATUSES,
  type FileRecord,
  type Note,
  type Project,
  type ProjectStatus,
  type Task,
} from "@/types/models";
import { countOwned, getOwned, listOwned, type Page } from "@/lib/data/firestore";
import { loadTasks, taskProgress, type TaskProgress } from "@/lib/data/tasks";
import { parseTags, toNumber } from "@/lib/utils";

/**
 * Same reasoning as `lib/data/tasks.ts`: the project filters stack several
 * predicates (status AND technology AND text), and Firestore only permits one
 * inequality clause. The collection is read once per request and sliced in
 * code, with an explicit `truncated` flag so the UI can admit the limit.
 */
const PAGE_SIZE = 200;
const MAX_PAGES = 5;

export type ProjectSet = { rows: Project[]; truncated: boolean };

export type ProjectSort = "manual" | "recent" | "title" | "status";

export type ProjectFilters = {
  status?: ProjectStatus | "all";
  tech?: string;
  q?: string;
  /** "published" | "draft" | "all" */
  visibility?: "published" | "draft" | "all";
  sort?: ProjectSort;
};

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  Planning: "Planning",
  Active: "Active",
  OnHold: "On hold",
  Completed: "Completed",
  Archived: "Archived",
};

export const PROJECT_STATUS_OPTIONS = PROJECT_STATUSES.map((status) => ({
  value: status,
  label: PROJECT_STATUS_LABELS[status],
}));

function normalizeProject(row: Project): Project {
  return {
    ...row,
    title: String(row.title ?? ""),
    slug: String(row.slug ?? ""),
    summary: String(row.summary ?? ""),
    body: String(row.body ?? ""),
    status: PROJECT_STATUSES.includes(row.status) ? row.status : "Planning",
    category: row.category ?? null,
    technologies: parseTags(row.technologies),
    coverImagePath: row.coverImagePath ?? null,
    repositoryUrl: row.repositoryUrl ?? null,
    demoUrl: row.demoUrl ?? null,
    featured: Boolean(row.featured),
    publishedToPortfolio: Boolean(row.publishedToPortfolio),
    sortOrder: toNumber(row.sortOrder, 0),
  };
}

export async function loadProjects(ownerId: string): Promise<ProjectSet> {
  const rows: Project[] = [];
  let cursor: string | null = null;

  for (let page = 0; page < MAX_PAGES; page += 1) {
    const result: Page<Project> = await listOwned<Project>(COLLECTIONS.projects, ownerId, {
      orderBy: "createdAt",
      limit: PAGE_SIZE,
      cursor,
    });
    rows.push(...result.rows.map(normalizeProject));
    cursor = result.nextCursor;
    if (!cursor) return { rows, truncated: false };
  }

  return { rows, truncated: true };
}

export async function getProjectById(ownerId: string, projectId: string): Promise<Project | null> {
  const row = await getOwned<Project>(COLLECTIONS.projects, projectId, ownerId);
  return row ? normalizeProject(row) : null;
}

/**
 * The dashboard links by document id, the portfolio links by slug, so one
 * lookup has to accept either. The slug path uses two equality clauses
 * (`ownerId` and `slug`) and therefore needs no range index.
 */
export async function getProjectByRef(ownerId: string, ref: string): Promise<Project | null> {
  const trimmed = ref.trim();
  if (!trimmed) return null;

  const byId = await getOwned<Project>(COLLECTIONS.projects, trimmed, ownerId);
  if (byId) return normalizeProject(byId);

  const bySlug = await listOwned<Project>(COLLECTIONS.projects, ownerId, {
    where: [["slug", "==", trimmed]],
    orderBy: "createdAt",
    limit: 1,
  });
  const row = bySlug.rows[0];
  return row ? normalizeProject(row) : null;
}

export function matchesProjectQuery(project: Project, needle: string): boolean {
  const query = needle.trim().toLowerCase();
  if (!query) return true;
  return (
    project.title.toLowerCase().includes(query) ||
    project.summary.toLowerCase().includes(query) ||
    project.body.toLowerCase().includes(query) ||
    (project.category ?? "").toLowerCase().includes(query) ||
    project.technologies.some((tech) => tech.includes(query))
  );
}

export function filterProjects(rows: Project[], filters: ProjectFilters): Project[] {
  const tech = (filters.tech ?? "").trim().toLowerCase();
  const visibility = filters.visibility ?? "all";

  const matched = rows.filter((project) => {
    if (filters.status && filters.status !== "all" && project.status !== filters.status) return false;
    if (tech && !project.technologies.includes(tech)) return false;
    if (visibility === "published" && !project.publishedToPortfolio) return false;
    if (visibility === "draft" && project.publishedToPortfolio) return false;
    if (filters.q && !matchesProjectQuery(project, filters.q)) return false;
    return true;
  });

  return sortProjects(matched, filters.sort ?? "manual");
}

export function sortProjects(rows: Project[], sort: ProjectSort = "manual"): Project[] {
  const copy = [...rows];
  switch (sort) {
    case "manual":
      return copy.sort(
        (a, b) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt),
      );
    case "recent":
      return copy.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    case "title":
      return copy.sort((a, b) => a.title.localeCompare(b.title));
    case "status":
      return copy.sort(
        (a, b) =>
          PROJECT_STATUSES.indexOf(a.status) - PROJECT_STATUSES.indexOf(b.status) ||
          a.title.localeCompare(b.title),
      );
  }
}

export type ProjectListResult = {
  rows: Array<Project & { progress: TaskProgress }>;
  truncated: boolean;
  taskTruncated: boolean;
  statusCounts: Record<ProjectStatus, number>;
  technologies: Array<{ tag: string; count: number }>;
};

/**
 * The list page needs per-project progress, which is a live count of that
 * project's tasks. Both collections are read once and joined in code, so the
 * progress bar reflects every task rather than a stored guess.
 */
export async function listProjectsWithProgress(
  ownerId: string,
  filters: ProjectFilters = {},
): Promise<ProjectListResult> {
  const [{ rows: projects, truncated }, { rows: tasks, truncated: taskTruncated }] =
    await Promise.all([loadProjects(ownerId), loadTasks(ownerId)]);

  const byProject = new Map<string, Project["id"][]>();
  for (const task of tasks) {
    if (!task.projectId) continue;
    const bucket = byProject.get(task.projectId);
    if (bucket) bucket.push(task.id);
    else byProject.set(task.projectId, [task.id]);
  }

  const emptyProgress: TaskProgress = {
    total: 0,
    completed: 0,
    open: 0,
    percent: 0,
    truncated: false,
  };

  const progressFor = (projectId: string): TaskProgress => {
    const ids = byProject.get(projectId);
    if (!ids || !ids.length) return emptyProgress;
    const idSet = new Set(ids);
    return taskProgress(tasks.filter((task) => idSet.has(task.id)), taskTruncated);
  };

  const visible = filterProjects(projects, filters);

  const statusCounts = Object.fromEntries(
    PROJECT_STATUSES.map((status) => [
      status,
      projects.filter((project) => project.status === status).length,
    ]),
  ) as Record<ProjectStatus, number>;

  const counts = new Map<string, number>();
  for (const project of projects) {
    for (const tech of project.technologies) counts.set(tech, (counts.get(tech) ?? 0) + 1);
  }

  return {
    rows: visible.map((project) => ({ ...project, progress: progressFor(project.id) })),
    truncated,
    taskTruncated,
    statusCounts,
    technologies: [...counts.entries()]
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag)),
  };
}

export type ProjectDetail = {
  project: Project;
  tasks: Awaited<ReturnType<typeof loadTasks>>["rows"];
  progress: TaskProgress;
  subtaskCounts: Record<string, { done: number; total: number }>;
  truncated: boolean;
};

export async function getProjectDetail(ownerId: string, ref: string): Promise<ProjectDetail | null> {
  const project = await getProjectByRef(ownerId, ref);
  if (!project) return null;

  const { rows: tasks, truncated } = await loadTasks(ownerId);
  const own = tasks.filter((task) => task.projectId === project.id);
  const ownIds = new Set(own.map((task) => task.id));
  const visible = own
    .filter((task) => !task.parentTaskId || !ownIds.has(task.parentTaskId))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt));

  const subtaskCounts: Record<string, { done: number; total: number }> = {};
  for (const parent of own) {
    const children = own.filter((task) => task.parentTaskId === parent.id);
    if (!children.length) continue;
    subtaskCounts[parent.id] = {
      total: children.length,
      done: children.filter((child) => child.status === "Completed").length,
    };
  }

  return { project, tasks: visible, progress: taskProgress(own, truncated), subtaskCounts, truncated };
}

export async function countProjects(ownerId: string): Promise<number> {
  return countOwned(COLLECTIONS.projects, ownerId);
}

/** Slugs that already exist, for the uniqueness pass in the write actions. */
export async function findProjectBySlug(
  ownerId: string,
  slug: string,
): Promise<Project | null> {
  const page = await listOwned<Project>(COLLECTIONS.projects, ownerId, {
    where: [["slug", "==", slug]],
    orderBy: "createdAt",
    limit: 2,
  });
  const row = page.rows[0];
  return row ? normalizeProject(row) : null;
}

/** Compact list for `select` inputs; keeps only what a form needs. */
export async function listProjectOptions(
  ownerId: string,
): Promise<Array<{ id: string; title: string; status: ProjectStatus }>> {
  const { rows } = await loadProjects(ownerId);
  return sortProjects(rows, "recent").map((project) => ({
    id: project.id,
    title: project.title,
    status: project.status,
  }));
}

export async function projectTitleMap(ownerId: string): Promise<Record<string, string>> {
  const { rows } = await loadProjects(ownerId);
  return Object.fromEntries(rows.map((project) => [project.id, project.title]));
}

/** How many tasks each project owns, for the count column without a second read per row. */
export async function projectTaskCounts(ownerId: string): Promise<Record<string, TaskProgress>> {
  const { rows: tasks, truncated } = await loadTasks(ownerId);
  const grouped = new Map<string, typeof tasks>();

  for (const task of tasks) {
    if (!task.projectId) continue;
    const bucket = grouped.get(task.projectId);
    if (bucket) bucket.push(task);
    else grouped.set(task.projectId, [task]);
  }

  const result: Record<string, TaskProgress> = {};
  for (const [projectId, rows] of grouped) result[projectId] = taskProgress(rows, truncated);
  return result;
}

/* --------------------------------------------------------------------------
 * Portfolio reads. The public site may only ever show what the owner has
 * explicitly published, so these never fall back to the unfiltered list.
 * ------------------------------------------------------------------------ */

export function publishedProjects(rows: Project[]): Project[] {
  return sortProjects(
    rows.filter((project) => project.publishedToPortfolio),
    "manual",
  );
}

export function featuredProjects(rows: Project[], limit = 6): Project[] {
  return publishedProjects(rows)
    .filter((project) => project.featured)
    .slice(0, limit);
}

export async function listPublishedProjects(ownerId: string): Promise<Project[]> {
  const { rows } = await loadProjects(ownerId);
  return publishedProjects(rows);
}

export async function listFeaturedProjects(ownerId: string, limit = 6): Promise<Project[]> {
  const { rows } = await loadProjects(ownerId);
  return featuredProjects(rows, limit);
}

/** Every technology in use, alphabetically — the portfolio filter. */
export async function listTechnologies(ownerId: string): Promise<string[]> {
  const { rows } = await loadProjects(ownerId);
  const set = new Set<string>();
  for (const project of rows) for (const tech of project.technologies) set.add(tech);
  return [...set].sort((a, b) => a.localeCompare(b));
}

/** Where a new project lands in the custom order, so it does not jump to the top. */
export async function nextProjectSortOrder(ownerId: string): Promise<number> {
  const { rows } = await loadProjects(ownerId);
  return rows.reduce((max, project) => Math.max(max, project.sortOrder), -1) + 1;
}

/**
 * Cover paths are offered from the vault rather than typed blind. Only records
 * that are actually images are listed, and the path shown is the storage path,
 * which is what the portfolio will resolve.
 */
export async function listImagePaths(ownerId: string, limit = 60): Promise<string[]> {
  const page = await listOwned<FileRecord>(
    COLLECTIONS.files,
    ownerId,
    { orderBy: "updatedAt", descending: true, limit },
  );

  return page.rows
    .filter((file) => /^image\//i.test(file.contentType ?? ""))
    .map((file) => file.storagePath || file.name)
    .filter(Boolean);
}

export type ProjectLinkedRecords = {
  files: FileRecord[];
  notes: Note[];
  /** Ids the tasks still point at but which no longer resolve. */
  missingFileIds: string[];
  missingNoteIds: string[];
};

/**
 * The detail page shows what the project's tasks point at. Task links are stored
 * as id arrays, so the unique ids are read once each rather than per task, and
 * ids that no longer resolve are reported instead of being hidden.
 */
export async function getProjectLinkedRecords(
  ownerId: string,
  tasks: Array<Pick<Task, "fileIds" | "noteIds">>,
  limit = 60,
): Promise<ProjectLinkedRecords> {
  const fileIds = [...new Set(tasks.flatMap((task) => task.fileIds ?? []))].slice(0, limit);
  const noteIds = [...new Set(tasks.flatMap((task) => task.noteIds ?? []))].slice(0, limit);

  const [files, notes] = await Promise.all([
    Promise.all(fileIds.map((id) => getOwned<FileRecord>(COLLECTIONS.files, id, ownerId))),
    Promise.all(noteIds.map((id) => getOwned<Note>(COLLECTIONS.notes, id, ownerId))),
  ]);

  return {
    files: files.filter((file): file is FileRecord => file !== null),
    notes: notes.filter((note): note is Note => note !== null),
    missingFileIds: fileIds.filter((_, index) => files[index] === null),
    missingNoteIds: noteIds.filter((_, index) => notes[index] === null),
  };
}
