"use server";

import {
  COLLECTIONS,
  PROJECT_STATUSES,
  type Project,
  type ProjectStatus,
} from "@/types/models";
import { bool, fail, guard, nullableStr, num, ok, raw, str, zodIssues } from "@/lib/actions/kit";
import { createOwned, deleteOwned, requireOwned, updateOwned } from "@/lib/data/firestore";
import { findProjectBySlug, loadProjects } from "@/lib/data/projects";
import { loadTasks } from "@/lib/data/tasks";
import { CACHE_TAGS, invalidate } from "@/lib/data/tags";
import { requireOwnerApi } from "@/lib/auth/dal";
import { ensureSlug, parseTags } from "@/lib/utils";
import { projectInputSchema, type ProjectInput } from "@/lib/validation/entities";

/**
 * Every action re-reads the session instead of trusting the page that rendered
 * the form, and takes only a reference plus the owner's change from the client:
 * ownership is derived from the document, never from a posted field.
 *
 * None of these call `redirect()`. They `invalidate()` first and return an
 * `ActionResult`, which lets one form component drive both the create page and
 * the edit dialog and still surface the real failure message in place.
 */

const MAX_SLUG_SUFFIX = 30;

async function requireProject(projectId: string, ownerId: string): Promise<Project> {
  return requireOwned<Project>(COLLECTIONS.projects, projectId, ownerId);
}

/**
 * Appends `-2`, `-3`, … until the slug is free, then reports whether it had to.
 * A silently rewritten URL is worse than a toast that says what happened.
 */
async function reserveSlug(
  ownerId: string,
  candidate: string,
  ignoreId: string | null,
): Promise<{ slug: string; adjusted: boolean }> {
  const first = await findProjectBySlug(ownerId, candidate);
  if (!first || first.id === ignoreId) return { slug: candidate, adjusted: false };

  for (let suffix = 2; suffix <= MAX_SLUG_SUFFIX + 1; suffix += 1) {
    const attempt = ensureSlug(`${candidate}-${suffix}`, candidate);
    const clash = await findProjectBySlug(ownerId, attempt);
    if (!clash || clash.id === ignoreId) return { slug: attempt, adjusted: true };
  }

  return { slug: ensureSlug(`${candidate}-${Date.now()}`, candidate), adjusted: true };
}

function readProjectFields(formData: FormData) {
  const title = str(formData, "title");
  const typedSlug = str(formData, "slug");
  const tagValues = formData.getAll("technologies");

  return {
    title,
    slug: ensureSlug(typedSlug || title, title || "project"),
    summary: str(formData, "summary"),
    body: raw(formData, "body"),
    status: str(formData, "status"),
    category: nullableStr(formData, "category"),
    technologies: parseTags(tagValues.length ? tagValues : str(formData, "technologies")),
    coverImagePath: nullableStr(formData, "coverImagePath"),
    repositoryUrl: nullableStr(formData, "repositoryUrl"),
    demoUrl: nullableStr(formData, "demoUrl"),
    featured: bool(formData, "featured"),
    publishedToPortfolio: bool(formData, "publishedToPortfolio"),
    sortOrder: num(formData, "sortOrder", 0),
  };
}

/**
 * Firestore refuses `undefined` as a field value, and two of these schema fields
 * are `.optional()` after a preprocessing step, so an absent link arrives as
 * undefined. The record is written out key by key, which also keeps an unexpected
 * extra form field from ever reaching a document.
 */
function projectRecord(
  data: ProjectInput,
  slug: string,
): Record<string, unknown> {
  return {
    title: data.title,
    slug,
    summary: data.summary,
    body: data.body,
    status: data.status,
    category: data.category ?? null,
    technologies: data.technologies,
    coverImagePath: data.coverImagePath ?? null,
    repositoryUrl: data.repositoryUrl ?? null,
    demoUrl: data.demoUrl ?? null,
    featured: data.featured,
    publishedToPortfolio: data.publishedToPortfolio,
    sortOrder: data.sortOrder,
  };
}

export async function createProject(formData: FormData) {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const fields = readProjectFields(formData);

    const parsed = projectInputSchema.safeParse(fields);
    if (!parsed.success) {
      return fail(parsed.error.issues[0]?.message ?? "Some fields need attention.", zodIssues(parsed.error));
    }

    const { slug, adjusted } = await reserveSlug(owner.uid, parsed.data.slug, null);
    const id = await createOwned(COLLECTIONS.projects, owner.uid, projectRecord(parsed.data, slug));

    invalidate(CACHE_TAGS.projects, CACHE_TAGS.overview, CACHE_TAGS.portfolio);
    return ok({ id, slug, slugAdjusted: adjusted });
  });
}

export async function updateProject(formData: FormData) {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const projectId = str(formData, "projectId");
    if (!projectId) return fail("Missing project reference.", { projectId: ["Missing project reference."] });

    const existing = await requireProject(projectId, owner.uid);
    const fields = readProjectFields(formData);

    const parsed = projectInputSchema.safeParse(fields);
    if (!parsed.success) {
      return fail(parsed.error.issues[0]?.message ?? "Some fields need attention.", zodIssues(parsed.error));
    }

    const { slug, adjusted } = await reserveSlug(owner.uid, parsed.data.slug, existing.id);
    await updateOwned(COLLECTIONS.projects, existing.id, owner.uid, projectRecord(parsed.data, slug));

    invalidate(CACHE_TAGS.projects, CACHE_TAGS.overview, CACHE_TAGS.portfolio);
    return ok({ id: existing.id, slug, slugAdjusted: adjusted });
  });
}

/**
 * Deleting a project cascades, deliberately: a task written to move one project
 * forward has no home once that project is gone. The detail page states the live
 * task count inside the confirmation, so the consequence is a number rather than
 * a euphemism. Notes and files are never deleted — they outlive the project they
 * were written for; a surviving subtask simply loses its parent link.
 */
export async function deleteProject(formData: FormData) {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const projectId = str(formData, "projectId");
    if (!projectId) return fail("Missing project reference.", { projectId: ["Missing project reference."] });

    const project = await requireProject(projectId, owner.uid);
    const { rows: tasks } = await loadTasks(owner.uid);

    const doomed = new Set<string>();
    for (const task of tasks) if (task.projectId === project.id) doomed.add(task.id);
    // Two passes catch children and grandchildren whose own projectId was never
    // set, so nothing is left pointing at a task that no longer exists.
    for (let pass = 0; pass < 2; pass += 1) {
      for (const task of tasks) {
        if (task.parentTaskId && doomed.has(task.parentTaskId)) doomed.add(task.id);
      }
    }

    await deleteOwned(COLLECTIONS.projects, project.id, owner.uid);
    for (const taskId of doomed) await deleteOwned(COLLECTIONS.tasks, taskId, owner.uid);

    invalidate(CACHE_TAGS.tasks, CACHE_TAGS.projects, CACHE_TAGS.overview, CACHE_TAGS.portfolio);
    return ok({ id: project.id, deletedTasks: doomed.size });
  });
}

export async function setPublished(formData: FormData) {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const projectId = str(formData, "projectId");
    if (!projectId) return fail("Missing project reference.");
    const value = str(formData, "value") !== "false";

    const project = await requireProject(projectId, owner.uid);
    await updateOwned(COLLECTIONS.projects, project.id, owner.uid, { publishedToPortfolio: value });

    invalidate(CACHE_TAGS.projects, CACHE_TAGS.overview, CACHE_TAGS.portfolio);
    return ok({ id: project.id, publishedToPortfolio: value });
  });
}

/** Featuring only means something for a published project, so the two stay honest. */
export async function setFeatured(formData: FormData) {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const projectId = str(formData, "projectId");
    if (!projectId) return fail("Missing project reference.");
    const value = str(formData, "value") !== "false";

    const project = await requireProject(projectId, owner.uid);
    if (value && !project.publishedToPortfolio) {
      return fail("Publish the project to the portfolio before featuring it.", {
        publishedToPortfolio: ["Publish the project to the portfolio before featuring it."],
      });
    }

    await updateOwned(COLLECTIONS.projects, project.id, owner.uid, { featured: value });
    invalidate(CACHE_TAGS.projects, CACHE_TAGS.overview, CACHE_TAGS.portfolio);
    return ok({ id: project.id, featured: value });
  });
}

/** `ids` arrive in the new display order; only rows that actually move are written. */
export async function reorder(formData: FormData) {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const ids = formData.getAll("ids").map(String).filter(Boolean);
    if (!ids.length) return fail("Nothing was reordered.");

    const { rows } = await loadProjects(owner.uid);
    const byId = new Map(rows.map((project) => [project.id, project]));

    let written = 0;
    for (const [index, id] of ids.entries()) {
      const project = byId.get(id);
      if (!project || project.sortOrder === index) continue;
      await updateOwned(COLLECTIONS.projects, project.id, owner.uid, { sortOrder: index });
      written += 1;
    }

    invalidate(CACHE_TAGS.projects, CACHE_TAGS.overview, CACHE_TAGS.portfolio);
    return ok({ written });
  });
}

/** Status is the one field the list rows change in place. */
export async function setStatus(formData: FormData) {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const projectId = str(formData, "projectId");
    const status = str(formData, "status") as ProjectStatus;
    if (!projectId) return fail("Missing project reference.");
    if (!PROJECT_STATUSES.includes(status)) return fail("Unknown project status.");

    await updateOwned(COLLECTIONS.projects, projectId, owner.uid, { status });
    invalidate(CACHE_TAGS.projects, CACHE_TAGS.overview, CACHE_TAGS.portfolio);
    return ok({ id: projectId, status });
  });
}
