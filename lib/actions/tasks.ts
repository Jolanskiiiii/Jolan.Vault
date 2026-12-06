"use server";

import {
  COLLECTIONS,
  TASK_PRIORITIES,
  TASK_STATUSES,
  type Task,
  type TaskPriority,
  type TaskStatus,
} from "@/types/models";
import {
  bool,
  fail,
  guard,
  isoDateTime,
  list,
  nullableStr,
  num,
  ok,
  raw,
  str,
  zodIssues,
} from "@/lib/actions/kit";
import {
  arrayRemove,
  arrayUnion,
  createOwned,
  deleteOwned,
  getOwned,
  nowIso,
  requireOwned,
  updateOwned,
} from "@/lib/data/firestore";
import { loadTasks, nextSortOrder } from "@/lib/data/tasks";
import { CACHE_TAGS, invalidate } from "@/lib/data/tags";
import { requireOwnerApi } from "@/lib/auth/dal";
import { parseTags } from "@/lib/utils";
import { taskInputSchema, type TaskInput } from "@/lib/validation/entities";

/**
 * Task mutations take a reference plus the change, never a row. The session is
 * re-read inside every action because a form can be POSTed without ever having
 * been rendered, and `requireOwned` is what stops one workspace id from being
 * used against another owner's document.
 */

const LINK_LIMIT = 40;

function readTaskFields(formData: FormData, existing?: Task) {
  const tagValues = formData.getAll("tags");
  const postedSortOrder = formData.get("sortOrder");

  return {
    projectId: nullableStr(formData, "projectId"),
    parentTaskId: nullableStr(formData, "parentTaskId"),
    title: str(formData, "title"),
    description: raw(formData, "description"),
    status: str(formData, "status"),
    priority: str(formData, "priority"),
    dueAt: isoDateTime(formData, "dueAt"),
    tags: parseTags(tagValues.length ? tagValues : str(formData, "tags")),
    fileIds: formData.has("fileIds") ? list(formData, "fileIds") : (existing?.fileIds ?? []),
    noteIds: formData.has("noteIds") ? list(formData, "noteIds") : (existing?.noteIds ?? []),
    sortOrder: postedSortOrder === null ? (existing?.sortOrder ?? 0) : num(formData, "sortOrder", 0),
  };
}

/**
 * Completion is a derived field, not one the form owns: any path that puts a
 * task in the last column stamps the time, and any path out of it clears it, so
 * "completed 3 days ago" cannot disagree with the column the card sits in.
 */
function completedAtFor(status: TaskStatus, existing?: Task | null): string | null {
  if (status !== "Completed") return null;
  return existing?.completedAt ?? nowIso();
}

async function requireTask(taskId: string, ownerId: string): Promise<Task> {
  return requireOwned<Task>(COLLECTIONS.tasks, taskId, ownerId);
}

/**
 * `optionalUrl`-style preprocessing leaves an absent link as `undefined`, and
 * Firestore rejects `undefined` outright. Writing the record key by key both
 * turns the missing refs into explicit nulls and stops an unexpected posted field
 * from becoming a stored one.
 */
function taskRecord(
  data: TaskInput,
  overrides: { sortOrder: number; completedAt: string | null },
): Record<string, unknown> {
  return {
    projectId: data.projectId ?? null,
    parentTaskId: data.parentTaskId ?? null,
    title: data.title,
    description: data.description,
    status: data.status,
    priority: data.priority,
    dueAt: data.dueAt ?? null,
    tags: data.tags,
    fileIds: data.fileIds,
    noteIds: data.noteIds,
    sortOrder: overrides.sortOrder,
    completedAt: overrides.completedAt,
  };
}

export async function createTask(formData: FormData) {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const fields = readTaskFields(formData);
    const status = TASK_STATUSES.includes(fields.status as TaskStatus)
      ? (fields.status as TaskStatus)
      : "Backlog";

    const parsed = taskInputSchema.safeParse({ ...fields, status });
    if (!parsed.success) {
      return fail(parsed.error.issues[0]?.message ?? "Some fields need attention.", zodIssues(parsed.error));
    }

    if (parsed.data.projectId) {
      const project = await getOwned(COLLECTIONS.projects, parsed.data.projectId, owner.uid);
      if (!project) return fail("That project no longer exists.", { projectId: ["That project no longer exists."] });
    }
    if (parsed.data.parentTaskId) {
      const parent = await getOwned(COLLECTIONS.tasks, parsed.data.parentTaskId, owner.uid);
      if (!parent) return fail("That parent task no longer exists.", { parentTaskId: ["That parent task no longer exists."] });
    }

    const { rows } = await loadTasks(owner.uid);
    const sortOrder = formData.has("sortOrder")
      ? parsed.data.sortOrder
      : nextSortOrder(rows, parsed.data.status);

    const id = await createOwned(
      COLLECTIONS.tasks,
      owner.uid,
      taskRecord(parsed.data, {
        sortOrder,
        completedAt: completedAtFor(parsed.data.status),
      }),
    );

    invalidate(CACHE_TAGS.tasks, CACHE_TAGS.projects, CACHE_TAGS.overview);
    return ok({ id });
  });
}

export async function updateTask(formData: FormData) {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const taskId = str(formData, "taskId");
    if (!taskId) return fail("Missing task reference.", { taskId: ["Missing task reference."] });

    const existing = await requireTask(taskId, owner.uid);
    const fields = readTaskFields(formData, existing);

    const parsed = taskInputSchema.safeParse(fields);
    if (!parsed.success) {
      return fail(parsed.error.issues[0]?.message ?? "Some fields need attention.", zodIssues(parsed.error));
    }

    if (parsed.data.parentTaskId === existing.id) {
      return fail("A task cannot be its own parent.", { parentTaskId: ["A task cannot be its own parent."] });
    }
    if (parsed.data.projectId) {
      const project = await getOwned(COLLECTIONS.projects, parsed.data.projectId, owner.uid);
      if (!project) return fail("That project no longer exists.", { projectId: ["That project no longer exists."] });
    }

    // Editing a card into (or out of) the last column moves it on the board, so
    // the manual position is re-taken from the destination column.
    const { rows } = await loadTasks(owner.uid);
    const changedColumn = existing.status !== parsed.data.status;
    const sortOrder = changedColumn && !formData.has("sortOrder")
      ? nextSortOrder(rows.filter((row) => row.id !== existing.id), parsed.data.status)
      : parsed.data.sortOrder;

    await updateOwned(
      COLLECTIONS.tasks,
      existing.id,
      owner.uid,
      taskRecord(parsed.data, { sortOrder, completedAt: completedAtFor(parsed.data.status, existing) }),
    );

    invalidate(CACHE_TAGS.tasks, CACHE_TAGS.projects, CACHE_TAGS.overview);
    return ok({ id: existing.id, status: parsed.data.status });
  });
}

/**
 * Subtasks go with their parent. The detail page states the child count before
 * this runs so the deletion is never a surprise.
 */
export async function deleteTask(formData: FormData) {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const taskId = str(formData, "taskId");
    if (!taskId) return fail("Missing task reference.", { taskId: ["Missing task reference."] });

    const task = await requireTask(taskId, owner.uid);
    const { rows } = await loadTasks(owner.uid);

    const doomed = new Set<string>([task.id]);
    for (let pass = 0; pass < 3; pass += 1) {
      for (const row of rows) {
        if (row.parentTaskId && doomed.has(row.parentTaskId)) doomed.add(row.id);
      }
    }

    await deleteOwned(COLLECTIONS.tasks, task.id, owner.uid);
    for (const id of doomed) {
      if (id === task.id) continue;
      await deleteOwned(COLLECTIONS.tasks, id, owner.uid);
    }

    invalidate(CACHE_TAGS.tasks, CACHE_TAGS.projects, CACHE_TAGS.overview);
    return ok({ id: task.id, deletedSubtasks: doomed.size - 1 });
  });
}

/**
 * Drag-and-drop write. `orderedNeighbourId` names the card the task lands
 * directly after (null puts it at the top), and because ties in `sortOrder` make
 * a board order meaningless, the whole destination column is renumbered and only
 * the rows whose position actually changed are written.
 */
export async function moveTask(
  taskId: string,
  status: TaskStatus,
  orderedNeighbourId: string | null = null,
) {
  return guard(async () => {
    const owner = await requireOwnerApi();
    if (!TASK_STATUSES.includes(status)) return fail("Unknown column.");
    if (!taskId) return fail("Missing task reference.");

    const task = await requireTask(taskId, owner.uid);
    const { rows } = await loadTasks(owner.uid);

    const byId = new Map(rows.map((row) => [row.id, row]));
    const column = rows
      .filter((row) => row.status === status && row.id !== task.id)
      .sort(
        (a, b) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
      );

    const order = column.map((row) => row.id);
    const neighbourIndex = orderedNeighbourId ? order.indexOf(orderedNeighbourId) : -1;
    const insertAt = orderedNeighbourId
      ? neighbourIndex >= 0
        ? neighbourIndex + 1
        : order.length
      : 0;
    order.splice(insertAt, 0, task.id);

    const completedAt = completedAtFor(status, task);
    let written = 0;

    for (const [index, id] of order.entries()) {
      const row = byId.get(id);
      if (!row) continue;
      const isMoved = id === task.id;
      const needsStatus = isMoved && row.status !== status;
      const needsCompletedAt = isMoved && (row.completedAt ?? null) !== completedAt;
      if (!needsStatus && !needsCompletedAt && row.sortOrder === index) continue;

      await updateOwned(COLLECTIONS.tasks, id, owner.uid, {
        ...(isMoved ? { status, completedAt } : {}),
        sortOrder: index,
      });
      written += 1;
    }

    invalidate(CACHE_TAGS.tasks, CACHE_TAGS.projects, CACHE_TAGS.overview);
    return ok({ id: task.id, status, position: insertAt, written });
  });
}

export async function completeTask(formData: FormData) {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const task = await requireTask(str(formData, "taskId"), owner.uid);
    const stamp = task.completedAt ?? nowIso();

    await updateOwned(COLLECTIONS.tasks, task.id, owner.uid, { status: "Completed", completedAt: stamp });
    invalidate(CACHE_TAGS.tasks, CACHE_TAGS.projects, CACHE_TAGS.overview);
    return ok({ id: task.id, status: "Completed" as const });
  });
}

/**
 * Reopening clears the completion stamp, otherwise a task sitting in Backlog
 * would still claim to be finished. The destination column is supplied by the
 * caller so "undo" can put a card back where it came from.
 */
export async function reopenTask(formData: FormData) {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const taskId = str(formData, "taskId");
    if (!taskId) return fail("Missing task reference.");

    const task = await requireTask(taskId, owner.uid);
    const requested = str(formData, "status") as TaskStatus;
    const status: TaskStatus =
      TASK_STATUSES.includes(requested) && requested !== "Completed" ? requested : "ToDo";

    await updateOwned(COLLECTIONS.tasks, task.id, owner.uid, { status, completedAt: null });
    invalidate(CACHE_TAGS.tasks, CACHE_TAGS.projects, CACHE_TAGS.overview);
    return ok({ id: task.id, status });
  });
}

export async function setPriority(formData: FormData) {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const taskId = str(formData, "taskId");
    const priority = str(formData, "priority") as TaskPriority;
    if (!taskId) return fail("Missing task reference.");
    if (!TASK_PRIORITIES.includes(priority)) return fail("Unknown priority.");

    const task = await requireTask(taskId, owner.uid);
    await updateOwned(COLLECTIONS.tasks, task.id, owner.uid, { priority });
    invalidate(CACHE_TAGS.tasks, CACHE_TAGS.projects, CACHE_TAGS.overview);
    return ok({ id: task.id, priority });
  });
}

async function toggleLink(
  formData: FormData,
  field: "fileIds" | "noteIds",
  collection: "files" | "notes",
  label: string,
  add: boolean,
) {
  const owner = await requireOwnerApi();
  const taskId = str(formData, "taskId");
  const recordId = str(formData, collection === "files" ? "fileId" : "noteId");
  if (!taskId) return fail("Missing task reference.");
  if (!recordId) return fail(`Pick a ${label.toLowerCase()} first.`);

  const task = await requireTask(taskId, owner.uid);
  const current = Array.isArray(task[field]) ? task[field] : [];
  const linked = current.includes(recordId);

  if (add) {
    if (linked) return fail(`That ${label.toLowerCase()} is already linked.`);
    if (current.length >= LINK_LIMIT) return fail(`A task links to at most ${LINK_LIMIT} ${label.toLowerCase()}s.`);
    const exists = await getOwned(COLLECTIONS[collection], recordId, owner.uid);
    if (!exists) return fail(`That ${label.toLowerCase()} no longer exists.`);
    await updateOwned(COLLECTIONS.tasks, task.id, owner.uid, { [field]: arrayUnion(recordId) });
  } else {
    if (!linked) return ok({ id: task.id, [field]: current });
    await updateOwned(COLLECTIONS.tasks, task.id, owner.uid, { [field]: arrayRemove(recordId) });
  }

  invalidate(CACHE_TAGS.tasks, CACHE_TAGS.projects, CACHE_TAGS.overview);
  return ok({ id: task.id });
}

export async function linkFile(formData: FormData) {
  return guard(() => toggleLink(formData, "fileIds", "files", "File", true));
}

export async function unlinkFile(formData: FormData) {
  return guard(() => toggleLink(formData, "fileIds", "files", "File", false));
}

export async function linkNote(formData: FormData) {
  return guard(() => toggleLink(formData, "noteIds", "notes", "Note", true));
}

export async function unlinkNote(formData: FormData) {
  return guard(() => toggleLink(formData, "noteIds", "notes", "Note", false));
}

/** Used by the quick-add row on a project page: title only, everything else default. */
export async function quickAddTask(formData: FormData) {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const title = str(formData, "title");
    if (!title) return fail("Give the task a title.", { title: ["Give the task a title."] });

    const projectId = nullableStr(formData, "projectId");
    if (projectId && !(await getOwned(COLLECTIONS.projects, projectId, owner.uid))) {
      return fail("That project no longer exists.");
    }

    const { rows } = await loadTasks(owner.uid);
    const id = await createOwned(COLLECTIONS.tasks, owner.uid, {
      projectId,
      parentTaskId: nullableStr(formData, "parentTaskId"),
      title,
      description: "",
      status: "ToDo",
      priority: "Medium",
      dueAt: isoDateTime(formData, "dueAt"),
      tags: parseTags(str(formData, "tags")),
      fileIds: [],
      noteIds: [],
      sortOrder: nextSortOrder(rows, "ToDo"),
      completedAt: null,
    });

    invalidate(CACHE_TAGS.tasks, CACHE_TAGS.projects, CACHE_TAGS.overview);
    return ok({ id });
  });
}

/** Marks the checkbox state a form posts as a real boolean before validation. */
export async function setSubtaskFlags(formData: FormData) {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const taskId = str(formData, "taskId");
    if (!taskId) return fail("Missing task reference.");

    const task = await requireTask(taskId, owner.uid);
    const completed = bool(formData, "completed");
    const status: TaskStatus = completed ? "Completed" : "ToDo";

    await updateOwned(COLLECTIONS.tasks, task.id, owner.uid, {
      status,
      completedAt: completedAtFor(status, task),
    });
    invalidate(CACHE_TAGS.tasks, CACHE_TAGS.projects, CACHE_TAGS.overview);
    return ok({ id: task.id, status });
  });
}
