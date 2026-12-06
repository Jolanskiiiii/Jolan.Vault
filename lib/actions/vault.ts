"use server";

import type { ZodError } from "zod";
import {
  arrayRemove,
  createOwned,
  deleteOwned,
  listOwned,
  requireOwned,
  updateOwned,
} from "@/lib/data/firestore";
import { CACHE_TAGS, invalidate } from "@/lib/data/tags";
import { fail, guard, ok, zodIssues, type ActionResult } from "@/lib/actions/kit";
import { requireOwner } from "@/lib/auth/dal";
import { storageBucket } from "@/lib/firebase/admin";
import {
  getFolderOrNull,
  getFolderSubtree,
  getFolderTrail,
  getStorageUsage,
} from "@/lib/data/vault";
import { COLLECTIONS, type FileRecord, type Folder } from "@/types/models";
import { fileInputSchema, folderInputSchema } from "@/lib/validation/entities";
import { formatBytes } from "@/lib/utils";

/**
 * Uploads arrive from the browser straight into Cloud Storage, so the metadata
 * write below has to assume the client is a stranger: it may name any path it
 * likes. The rules confine the bytes to `owners/{uid}/{fileId}/…`, and these
 * checks make sure the record can only point inside the folder the session owns.
 */
const FILE_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{7,63}$/;
const PATH_LEAF_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._ -]{0,119}$/;
const MAX_FOLDER_DEPTH = 8;
const WRITE_CONCURRENCY = 20;

function issueMessage(error: ZodError): string {
  const first: ZodError["issues"][number] | undefined = error.issues[0];
  if (!first) return "Some fields need attention.";
  return `${first.path.join(".") || "value"}: ${first.message}`;
}

function chunk<T>(rows: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let start = 0; start < rows.length; start += size) out.push(rows.slice(start, start + size));
  return out;
}

function isMissing(error: unknown): boolean {
  return (error as { code?: number } | null)?.code === 404;
}

/**
 * A storage delete that fails leaves an unreferenced object, never a broken
 * record, so the error is logged rather than thrown back at the owner.
 */
async function removeStorageObject(storagePath: string): Promise<void> {
  try {
    await storageBucket().file(storagePath).delete({ ignoreNotFound: true });
  } catch (error) {
    console.error("[vault] storage object could not be deleted", storagePath, error);
  }
}

/**
 * Best-effort tidy-up of the `fileIds` links other modules keep. Losing these
 * must never fail a delete the owner already confirmed, so failures only log.
 */
async function detachFileReferences(ownerId: string, fileIds: string[]): Promise<void> {
  if (fileIds.length === 0) return;

  for (const collection of [COLLECTIONS.tasks, COLLECTIONS.resources] as const) {
    const affected = new Map<string, string[]>();

    for (const fileId of fileIds) {
      const { rows } = await listOwned<{ id: string; ownerId: string }>(
        collection,
        ownerId,
        { where: [["fileIds", "array-contains", fileId]], limit: 100 },
      );
      for (const row of rows) affected.set(row.id, [...(affected.get(row.id) ?? []), fileId]);
    }

    for (const [docId, ids] of affected) {
      for (const fileId of ids) {
        await updateOwned(collection, docId, ownerId, { fileIds: arrayRemove(fileId) });
      }
    }
  }
}

async function assertFolderIsMine(
  ownerId: string,
  folderId: string | null | undefined,
  label: string,
): Promise<string | null> {
  if (!folderId) return null;
  const folder = await getFolderOrNull(ownerId, folderId);
  if (!folder) return `Choose a ${label} that exists in your vault.`;
  return null;
}

export async function createFolder(input: {
  name: string;
  parentId?: string | null;
  description?: string;
  accent?: string | null;
}): Promise<ActionResult<{ id: string; name: string }>> {
  return guard(async () => {
    const { uid } = await requireOwner();
    const parsed = folderInputSchema.safeParse({
      name: input.name,
      parentId: input.parentId ?? null,
      description: input.description ?? "",
      accent: input.accent ?? null,
    });
    if (!parsed.success) return fail(issueMessage(parsed.error), zodIssues(parsed.error));

    if (parsed.data.parentId) {
      const error = await assertFolderIsMine(uid, parsed.data.parentId, "parent folder");
      if (error) return fail(error);
      const depth = (await getFolderTrail(uid, parsed.data.parentId)).length;
      if (depth >= MAX_FOLDER_DEPTH) {
        return fail(`Folders stop at ${MAX_FOLDER_DEPTH} levels. Pick a shallower parent.`);
      }
    }

    const id = await createOwned(
      COLLECTIONS.folders,
      uid,
      {
        name: parsed.data.name,
        parentId: parsed.data.parentId ?? null,
        description: parsed.data.description ?? "",
        accent: parsed.data.accent ?? null,
      },
    );

    invalidate(CACHE_TAGS.vault, CACHE_TAGS.overview);
    return ok({ id, name: parsed.data.name });
  });
}

export async function renameFolder(input: {
  folderId: string;
  name: string;
  description?: string;
  accent?: string | null;
}): Promise<ActionResult<{ name: string }>> {
  return guard(async () => {
    const { uid } = await requireOwner();
    const current = await requireOwned<Folder>(COLLECTIONS.folders, input.folderId, uid);
    const parsed = folderInputSchema.safeParse({
      name: input.name,
      parentId: current.parentId,
      description: input.description ?? current.description ?? "",
      accent: input.accent ?? current.accent ?? null,
    });
    if (!parsed.success) return fail(issueMessage(parsed.error), zodIssues(parsed.error));

    await updateOwned(
      COLLECTIONS.folders,
      current.id,
      uid,
      {
        name: parsed.data.name,
        description: parsed.data.description ?? "",
        accent: parsed.data.accent ?? null,
      },
    );

    invalidate(CACHE_TAGS.vault, CACHE_TAGS.overview);
    return ok({ name: parsed.data.name });
  });
}

export async function moveFolder(input: {
  folderId: string;
  targetParentId: string | null;
}): Promise<ActionResult<{ name: string }>> {
  return guard(async () => {
    const { uid } = await requireOwner();
    const current = await requireOwned<Folder>(COLLECTIONS.folders, input.folderId, uid);

    if (input.targetParentId === current.id) {
      return fail("A folder cannot be moved inside itself.");
    }
    if (input.targetParentId) {
      const error = await assertFolderIsMine(uid, input.targetParentId, "destination folder");
      if (error) return fail(error);
    }

    const subtree = await getFolderSubtree(uid, current.id);
    if (input.targetParentId && subtree.folders.some((folder) => folder.id === input.targetParentId)) {
      return fail("You cannot move a folder inside one of its own subfolders.");
    }

    const targetDepth = input.targetParentId
      ? (await getFolderTrail(uid, input.targetParentId)).length
      : 0;
    if (targetDepth + 1 > MAX_FOLDER_DEPTH) {
      return fail(`Folders stop at ${MAX_FOLDER_DEPTH} levels. Pick a shallower destination.`);
    }

    await updateOwned(COLLECTIONS.folders, current.id, uid, { parentId: input.targetParentId ?? null });

    invalidate(CACHE_TAGS.vault, CACHE_TAGS.overview);
    return ok({ name: current.name });
  });
}

/**
 * Refuses a folder that still holds anything unless `cascade` is explicitly
 * true, so the UI has to say out loud what is about to be removed. The counts
 * come back from the action and are what the confirmation toast repeats.
 */
export async function deleteFolder(input: {
  folderId: string;
  cascade: boolean;
}): Promise<ActionResult<{ name: string; folders: number; files: number; bytes: number }>> {
  return guard(async () => {
    const { uid } = await requireOwner();
    const current = await requireOwned<Folder>(COLLECTIONS.folders, input.folderId, uid);
    const subtree = await getFolderSubtree(uid, current.id);

    const nested = subtree.folders.filter((folder) => folder.id !== current.id);
    const bytes = subtree.files.reduce((total, file) => total + (file.sizeBytes ?? 0), 0);

    if ((nested.length > 0 || subtree.files.length > 0) && !input.cascade) {
      const held = [
        nested.length > 0 ? `${nested.length} subfolder${nested.length === 1 ? "" : "s"}` : "",
        subtree.files.length > 0 ? `${subtree.files.length} file${subtree.files.length === 1 ? "" : "s"}` : "",
      ]
        .filter(Boolean)
        .join(" and ");
      return fail(`"${current.name}" still holds ${held}. Confirm the cascade to remove them too.`);
    }

    for (const batch of chunk(subtree.files, WRITE_CONCURRENCY)) {
      await Promise.all(batch.map((file) => removeStorageObject(file.storagePath)));
    }
    for (const batch of chunk(subtree.files, WRITE_CONCURRENCY)) {
      await Promise.all(batch.map((file) => deleteOwned(COLLECTIONS.files, file.id, uid)));
    }
    for (const batch of chunk(subtree.folders, WRITE_CONCURRENCY)) {
      await Promise.all(batch.map((folder) => deleteOwned(COLLECTIONS.folders, folder.id, uid)));
    }

    try {
      await detachFileReferences(uid, subtree.files.map((file) => file.id));
    } catch (error) {
      console.error("[vault] reference cleanup failed", error);
    }

    invalidate(CACHE_TAGS.vault, CACHE_TAGS.overview);
    return ok({
      name: current.name,
      folders: subtree.folders.length,
      files: subtree.files.length,
      bytes,
    });
  });
}

/**
 * Called once the browser has finished streaming bytes to Storage. The record is
 * written from what Cloud Storage reports about the object, not from what the
 * browser claims it uploaded.
 */
export async function createFileRecord(input: {
  fileId: string;
  name: string;
  storagePath: string;
  contentType: string;
  sizeBytes: number;
  folderId?: string | null;
  tags?: string[];
  description?: string;
}): Promise<ActionResult<{ id: string; name: string; sizeBytes: number; contentType: string }>> {
  return guard(async () => {
    const { uid } = await requireOwner();

    if (!FILE_ID_PATTERN.test(input.fileId)) {
      return fail("The upload reference was rejected. Try uploading the file again.");
    }

    const prefix = `owners/${uid}/${input.fileId}/`;
    const leaf = input.storagePath.startsWith(prefix) ? input.storagePath.slice(prefix.length) : "";
    if (!leaf || !PATH_LEAF_PATTERN.test(leaf) || leaf.includes("..")) {
      return fail("That storage path is outside your own vault folder, so it was rejected.");
    }

    const object = storageBucket().file(input.storagePath);
    let reported: { size?: string | number; contentType?: string };
    try {
      const [metadata] = await object.getMetadata();
      reported = metadata;
    } catch (error) {
      if (isMissing(error)) {
        return fail("The upload never reached storage, so nothing was saved. Try again.");
      }
      throw error;
    }

    const sizeBytes = Number(reported.size ?? input.sizeBytes);
    const contentType = reported.contentType || input.contentType || "application/octet-stream";

    const parsed = fileInputSchema.safeParse({
      name: input.name,
      storagePath: input.storagePath,
      contentType,
      sizeBytes,
      folderId: input.folderId ?? null,
      tags: input.tags ?? [],
      description: input.description ?? "",
      favorite: false,
      archived: false,
    });
    if (!parsed.success) {
      await removeStorageObject(input.storagePath);
      return fail(issueMessage(parsed.error), zodIssues(parsed.error));
    }

    const folderError = await assertFolderIsMine(uid, parsed.data.folderId, "destination folder");
    if (folderError) {
      await removeStorageObject(input.storagePath);
      return fail(folderError);
    }

    const existing = await listOwned<FileRecord>(COLLECTIONS.files, uid, {
      where: [["storagePath", "==", input.storagePath]],
      limit: 1,
    });
    if (existing.rows.length > 0) {
      return fail("That file is already recorded in the vault.");
    }

    const usage = await getStorageUsage(uid);
    if (usage.usedBytes + sizeBytes > usage.quotaBytes) {
      await removeStorageObject(input.storagePath);
      return fail(
        `This upload is ${formatBytes(sizeBytes)} and only ${formatBytes(
          usage.freeBytes,
        )} of your ${formatBytes(usage.quotaBytes)} quota is free. Raise the quota in Settings or clear space first.`,
      );
    }

    const id = await createOwned(
      COLLECTIONS.files,
      uid,
      {
        name: parsed.data.name,
        storagePath: parsed.data.storagePath,
        contentType: parsed.data.contentType || "application/octet-stream",
        sizeBytes: parsed.data.sizeBytes,
        checksum: parsed.data.checksum ?? null,
        folderId: parsed.data.folderId ?? null,
        tags: parsed.data.tags ?? [],
        description: parsed.data.description ?? "",
        favorite: false,
        archived: false,
        lastAccessedAt: null,
      },
      input.fileId,
    );

    invalidate(CACHE_TAGS.vault, CACHE_TAGS.overview);
    return ok({ id, name: parsed.data.name, sizeBytes: parsed.data.sizeBytes, contentType });
  });
}

/**
 * Renames, describes, re-tags and re-homes a file. The storage object keeps the
 * name it was uploaded under, so none of this can break an existing link.
 */
export async function updateFileMeta(input: {
  fileId: string;
  name: string;
  description?: string;
  tags?: string[];
  folderId?: string | null;
}): Promise<ActionResult<{ id: string; name: string }>> {
  return guard(async () => {
    const { uid } = await requireOwner();
    const current = await requireOwned<FileRecord>(COLLECTIONS.files, input.fileId, uid);
    const parsed = fileInputSchema
      .pick({ name: true, description: true, tags: true, folderId: true })
      .safeParse({
        name: input.name,
        description: input.description ?? current.description ?? "",
        tags: input.tags ?? current.tags ?? [],
        folderId: input.folderId ?? null,
      });
    if (!parsed.success) return fail(issueMessage(parsed.error), zodIssues(parsed.error));

    const folderError = await assertFolderIsMine(uid, parsed.data.folderId, "destination folder");
    if (folderError) return fail(folderError);

    await updateOwned(
      COLLECTIONS.files,
      current.id,
      uid,
      {
        name: parsed.data.name,
        description: parsed.data.description ?? "",
        tags: parsed.data.tags ?? [],
        folderId: parsed.data.folderId ?? null,
      },
    );

    invalidate(CACHE_TAGS.vault, CACHE_TAGS.overview);
    return ok({ id: current.id, name: parsed.data.name });
  });
}

/**
 * The new state is decided from the stored record, not from the value the
 * browser sent, so a stale row can never double-toggle.
 */
export async function toggleFavorite(input: {
  fileId: string;
}): Promise<ActionResult<{ favorite: boolean }>> {
  return guard(async () => {
    const { uid } = await requireOwner();
    const current = await requireOwned<FileRecord>(COLLECTIONS.files, input.fileId, uid);
    const favorite = !current.favorite;
    await updateOwned(COLLECTIONS.files, current.id, uid, { favorite });

    invalidate(CACHE_TAGS.vault, CACHE_TAGS.overview);
    return ok({ favorite });
  });
}

export async function setArchived(input: {
  fileId: string;
  archived: boolean;
}): Promise<ActionResult<{ archived: boolean; name: string }>> {
  return guard(async () => {
    const { uid } = await requireOwner();
    const current = await requireOwned<FileRecord>(COLLECTIONS.files, input.fileId, uid);
    await updateOwned(COLLECTIONS.files, current.id, uid, { archived: input.archived });

    invalidate(CACHE_TAGS.vault, CACHE_TAGS.overview);
    return ok({ archived: input.archived, name: current.name });
  });
}

/**
 * Removes the bytes first, then the document: an orphaned object costs storage
 * and can be found again, a record pointing at nothing is a broken link.
 */
export async function deleteFile(input: {
  fileId: string;
}): Promise<ActionResult<{ name: string; sizeBytes: number }>> {
  return guard(async () => {
    const { uid } = await requireOwner();
    const current = await requireOwned<FileRecord>(COLLECTIONS.files, input.fileId, uid);

    await removeStorageObject(current.storagePath);
    await deleteOwned(COLLECTIONS.files, current.id, uid);

    try {
      await detachFileReferences(uid, [current.id]);
    } catch (error) {
      console.error("[vault] reference cleanup failed", error);
    }

    invalidate(CACHE_TAGS.vault, CACHE_TAGS.overview);
    return ok({ name: current.name, sizeBytes: current.sizeBytes });
  });
}
