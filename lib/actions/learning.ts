"use server";

import type { ZodError } from "zod";
import { requireOwnerApi } from "@/lib/auth/dal";
import {
  bool,
  fail,
  guard,
  nullableStr,
  ok,
  raw,
  str,
  zodIssues,
  type ActionResult,
} from "@/lib/actions/kit";
import { isResourceStatus } from "@/lib/data/learning";
import {
  createOwned,
  deleteOwned,
  getOwned,
  nowIso,
  requireOwned,
  updateOwned,
} from "@/lib/data/firestore";
import { CACHE_TAGS, invalidate } from "@/lib/data/tags";
import { resourceInputSchema } from "@/lib/validation/entities";
import { COLLECTIONS, RESOURCE_STATUSES, type FileRecord, type Resource, type ResourceStatus } from "@/types/models";
import { parseTags } from "@/lib/utils";

/**
 * Learning Hub mutations.
 *
 * Every action re-reads the session and re-reads the document under that owner,
 * so a client can name an id but cannot address a record it does not own.
 *
 * Invalidations follow the project rule for every mutation: the resources,
 * snippets and shared overview tags are all cleared, even though a resource write
 * only reads from the first two today — the overview dashboard draws tiles from
 * all of them, and over-invalidating one tag is cheap. No action redirects, so
 * there is no redirect ordering to get wrong. The create action hands the new id
 * back and the caller navigates.
 */

type Stamps = {
  status: ResourceStatus;
  startedAt: string | null;
  completedAt: string | null;
};

function issueMessage(error: ZodError): string {
  return error.issues[0]?.message ?? "Some fields need attention.";
}

/**
 * `startedAt` is stamped the first time a resource genuinely enters Learning and
 * never overwritten, so re-reading a finished course does not reset its history.
 * `completedAt` records the moment it enters Completed and clears when the work
 * reopens. A stage the resource never reached stays null.
 */
function stampStatusChange(
  current: { status: ResourceStatus; startedAt: string | null; completedAt: string | null },
  next: ResourceStatus,
  at: string,
): Stamps {
  let startedAt = current.startedAt;
  let completedAt = current.completedAt;

  if (next === "Learning" && current.status !== "Learning" && !startedAt) startedAt = at;
  if (next === "Completed" && current.status !== "Completed") completedAt = at;
  if (next !== "Completed" && current.status === "Completed") completedAt = null;

  return { status: next, startedAt, completedAt };
}

/** Module-local: a `"use server"` file may only export async functions. */
function nextResourceStatus(current: ResourceStatus): ResourceStatus | null {
  const index = RESOURCE_STATUSES.indexOf(current);
  if (index < 0 || index === RESOURCE_STATUSES.length - 1) return null;
  return RESOURCE_STATUSES[index + 1];
}

function resourceValues(formData: FormData) {
  return {
    title: str(formData, "title"),
    url: nullableStr(formData, "url"),
    fileId: nullableStr(formData, "fileId"),
    categoryId: nullableStr(formData, "categoryId"),
    // Markdown, untrimmed so line breaks survive; rendered with MarkdownBody.
    summary: raw(formData, "summary"),
    status: str(formData, "status") || "ToLearn",
    tags: parseTags(str(formData, "tags")),
    favorite: bool(formData, "favorite"),
  };
}

/** A link must point at a file the owner actually has in the vault. */
async function fileProblem(ownerId: string, fileId: string | null): Promise<string | null> {
  if (!fileId) return null;
  const file = await getOwned<FileRecord>(COLLECTIONS.files, fileId, ownerId);
  return file ? null : "That file is not in your vault.";
}

export async function createResource(formData: FormData): Promise<ActionResult<{ id: string }>> {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const parsed = resourceInputSchema.safeParse(resourceValues(formData));
    if (!parsed.success) return fail(issueMessage(parsed.error), zodIssues(parsed.error));

    const input = parsed.data;
    const fileError = await fileProblem(owner.uid, input.fileId ?? null);
    if (fileError) return fail(fileError, { fileId: [fileError] });

    const stamp = stampStatusChange(
      { status: "ToLearn", startedAt: null, completedAt: null },
      input.status,
      nowIso(),
    );

    const id = await createOwned(COLLECTIONS.resources, owner.uid, {
      title: input.title,
      url: input.url ?? null,
      fileId: input.fileId ?? null,
      categoryId: input.categoryId ?? null,
      summary: input.summary,
      status: stamp.status,
      tags: input.tags,
      favorite: input.favorite,
      startedAt: stamp.startedAt,
      completedAt: stamp.completedAt,
    });

    invalidate(CACHE_TAGS.resources, CACHE_TAGS.snippets, CACHE_TAGS.overview);
    return ok({ id });
  });
}

/**
 * The status stage is the only place `startedAt`/`completedAt` are written, so a
 * form edit cannot invent a date the resource never reached.
 */
export async function updateResource(
  resourceId: string,
  formData: FormData,
): Promise<ActionResult> {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const id = String(resourceId ?? "").trim();
    if (!id) return fail("No resource was named.");

    const current = await requireOwned<Resource>(COLLECTIONS.resources, id, owner.uid);
    const parsed = resourceInputSchema.safeParse(resourceValues(formData));
    if (!parsed.success) return fail(issueMessage(parsed.error), zodIssues(parsed.error));

    const input = parsed.data;
    const fileError = await fileProblem(owner.uid, input.fileId ?? null);
    if (fileError) return fail(fileError, { fileId: [fileError] });

    const stamp = stampStatusChange(current, input.status, nowIso());

    await updateOwned(COLLECTIONS.resources, id, owner.uid, {
      title: input.title,
      url: input.url ?? null,
      fileId: input.fileId ?? null,
      categoryId: input.categoryId ?? null,
      summary: input.summary,
      status: stamp.status,
      tags: input.tags,
      favorite: input.favorite,
      startedAt: stamp.startedAt,
      completedAt: stamp.completedAt,
    });

    invalidate(CACHE_TAGS.resources, CACHE_TAGS.snippets, CACHE_TAGS.overview);
    return ok();
  });
}

export async function deleteResource(resourceId: string): Promise<ActionResult> {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const id = String(resourceId ?? "").trim();
    if (!id) return fail("No resource was named.");

    await deleteOwned(COLLECTIONS.resources, id, owner.uid);
    invalidate(CACHE_TAGS.resources, CACHE_TAGS.snippets, CACHE_TAGS.overview);
    return ok();
  });
}

/**
 * Advances ToLearn → Learning → Completed → Archived, or moves to an explicitly
 * named stage. With no `to` field it walks forward one stage and stops at
 * Archived.
 */
export async function advanceStatus(
  formData: FormData,
): Promise<ActionResult<{ status: ResourceStatus }>> {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const id = str(formData, "id");
    if (!id) return fail("No resource was named.");

    const current = await requireOwned<Resource>(COLLECTIONS.resources, id, owner.uid);
    const requested = str(formData, "to");

    let next: ResourceStatus | null;
    if (requested) {
      next = isResourceStatus(requested) ? requested : null;
      if (!next) return fail("That is not a learning stage.");
    } else {
      next = nextResourceStatus(current.status);
      if (!next) return fail("Archived is the last stage.");
    }

    if (next === current.status) {
      return ok({ status: next });
    }

    const stamp = stampStatusChange(current, next, nowIso());
    await updateOwned(COLLECTIONS.resources, id, owner.uid, {
      status: stamp.status,
      startedAt: stamp.startedAt,
      completedAt: stamp.completedAt,
    });

    invalidate(CACHE_TAGS.resources, CACHE_TAGS.snippets, CACHE_TAGS.overview);
    return ok({ status: next });
  });
}

/** The current value is read from the document, so a stale client cannot pin it. */
export async function toggleFavorite(formData: FormData): Promise<ActionResult<{ favorite: boolean }>> {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const id = str(formData, "id");
    if (!id) return fail("No resource was named.");

    const current = await requireOwned<Resource>(COLLECTIONS.resources, id, owner.uid);
    const favorite = !current.favorite;
    await updateOwned(COLLECTIONS.resources, id, owner.uid, { favorite });

    invalidate(CACHE_TAGS.resources, CACHE_TAGS.snippets, CACHE_TAGS.overview);
    return ok({ favorite });
  });
}

/** Points a resource at a vault file, or clears the link with an empty value. */
export async function linkFile(formData: FormData): Promise<ActionResult<{ fileId: string | null }>> {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const id = str(formData, "id");
    if (!id) return fail("No resource was named.");

    await requireOwned<Resource>(COLLECTIONS.resources, id, owner.uid);

    const fileId = nullableStr(formData, "fileId");
    const fileError = await fileProblem(owner.uid, fileId);
    if (fileError) return fail(fileError, { fileId: [fileError] });

    await updateOwned(COLLECTIONS.resources, id, owner.uid, { fileId });
    invalidate(CACHE_TAGS.resources, CACHE_TAGS.snippets, CACHE_TAGS.overview);
    return ok({ fileId });
  });
}
