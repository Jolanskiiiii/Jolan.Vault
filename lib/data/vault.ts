import "server-only";

import {
  countOwned,
  getOwned,
  listOwned,
  sumOwned,
  type OwnedRecord,
  type Page,
} from "@/lib/data/firestore";
import { getWorkspaceSettings } from "@/lib/data/settings";
import { percent } from "@/lib/utils";
import { COLLECTIONS, type FileRecord, type Folder } from "@/types/models";

/**
 * The vault is browsed as a tree, but Firestore has no way to ask for "this
 * folder and everything under it". Rather than issue one query per folder, the
 * module reads the owner's folders and files once (paged, capped) and derives
 * counts, breadcrumbs, subtrees and keyword matches in memory.
 *
 * The caps are deliberate and reported to the UI through `truncated` so the
 * page can say "searched the first N files" instead of silently lying about the
 * rest of the collection. Storage totals never come from this scan: they use the
 * `sumOwned` aggregate, which sees every row regardless of the cap.
 */
const PAGE_SIZE = 200;
const MAX_FILES_SCANNED = 2000;
const MAX_FOLDERS_SCANNED = 1000;
const MAX_TRAIL_HOPS = 24;

/** Stand-in map key for files that live at the vault root. */
export const ROOT_FOLDER_KEY = "__root__";

export type VaultView = "all" | "favorites" | "archived" | "recent";
export type VaultSort = "name" | "newest" | "oldest" | "updated" | "largest" | "smallest";

const VIEWS: VaultView[] = ["all", "favorites", "archived", "recent"];
const SORTS: VaultSort[] = ["name", "newest", "oldest", "updated", "largest", "smallest"];

export function parseVaultView(value: string | string[] | undefined): VaultView {
  return VIEWS.includes(value as VaultView) ? (value as VaultView) : "all";
}

export function parseVaultSort(value: string | string[] | undefined): VaultSort {
  return SORTS.includes(value as VaultSort) ? (value as VaultSort) : "name";
}

export type FolderStats = { files: number; bytes: number };
export type SubtreeStats = { folders: number; files: number; bytes: number };

/**
 * What the browser is allowed to know about a file. `storagePath` and `checksum`
 * stay on the server: the download route resolves them from the document id, so
 * the client never needs — and never receives — the bucket path.
 */
export type VaultFileItem = {
  id: string;
  name: string;
  contentType: string;
  sizeBytes: number;
  tags: string[];
  description: string;
  favorite: boolean;
  archived: boolean;
  folderId: string | null;
  folderName: string | null;
  createdAt: string;
  updatedAt: string;
  lastAccessedAt: string | null;
};

export function toVaultFileItem(file: FileRecord, folderName: string | null): VaultFileItem {
  return {
    id: file.id,
    name: file.name,
    contentType: file.contentType || "application/octet-stream",
    sizeBytes: file.sizeBytes ?? 0,
    tags: file.tags ?? [],
    description: file.description ?? "",
    favorite: Boolean(file.favorite),
    archived: Boolean(file.archived),
    folderId: file.folderId ?? null,
    folderName,
    createdAt: file.createdAt,
    updatedAt: file.updatedAt,
    lastAccessedAt: file.lastAccessedAt ?? null,
  };
}

export type StorageUsage = {
  /** Active (non-archived) bytes, straight from a Firestore aggregate. */
  usedBytes: number;
  archivedBytes: number;
  quotaBytes: number;
  fileCount: number;
  percentUsed: number;
  freeBytes: number;
  overQuota: boolean;
};

export type VaultSnapshot = {
  /** Folders shown in this view, always ordered by name. */
  folders: Folder[];
  /** Every folder in the vault: the move picker needs targets the view hides. */
  allFolders: Folder[];
  /** Files shown in this view, ordered by `sort`, with the bucket path removed. */
  files: VaultFileItem[];
  /** Root → current. Empty for the vault root and for vault-wide views. */
  trail: Folder[];
  current: Folder | null;
  /** Direct-file counts per folder id, plus `ROOT_FOLDER_KEY` for the root. */
  stats: Record<string, FolderStats>;
  /** Recursive totals per folder id, used by the delete confirmation copy. */
  subtree: Record<string, SubtreeStats>;
  storage: StorageUsage;
  view: VaultView;
  query: string;
  sort: VaultSort;
  /** Whole-vault totals the header can quote honestly. */
  totalFolders: number;
  totalFiles: number;
  truncated: boolean;
};

export type VaultRead = {
  folderId: string | null;
  view: VaultView;
  query: string;
  sort: VaultSort;
};

type Scan<T> = { rows: T[]; truncated: boolean };

/**
 * Walks a collection page by page. `listOwned` hands back the last `orderBy`
 * value as the cursor, so the scan is ordered on a field that never changes.
 */
async function scan<T extends OwnedRecord>(
  name: typeof COLLECTIONS[keyof typeof COLLECTIONS],
  ownerId: string,
  cap: number,
): Promise<Scan<T>> {
  const rows: T[] = [];
  let cursor: string | null = null;
  let truncated = false;
  const maxPages = Math.ceil(cap / PAGE_SIZE) + 1;

  for (let page = 0; page < maxPages; page += 1) {
    const result: Page<T> = await listOwned<T>(name, ownerId, {
      orderBy: "createdAt",
      limit: PAGE_SIZE,
      cursor,
    });
    rows.push(...result.rows);
    cursor = result.nextCursor;

    if (rows.length >= cap) {
      truncated = cursor !== null;
      break;
    }
    if (!cursor) break;
  }

  return { rows: rows.slice(0, cap), truncated };
}

export async function listAllFolders(ownerId: string): Promise<Folder[]> {
  const { rows } = await scan<Folder>(COLLECTIONS.folders, ownerId, MAX_FOLDERS_SCANNED);
  return rows;
}

export async function listAllFiles(ownerId: string): Promise<FileRecord[]> {
  const { rows } = await scan<FileRecord>(COLLECTIONS.files, ownerId, MAX_FILES_SCANNED);
  return rows;
}

export async function getFolderOrNull(ownerId: string, folderId: string): Promise<Folder | null> {
  return getOwned<Folder>(COLLECTIONS.folders, folderId, ownerId);
}

export async function getFileOrNull(ownerId: string, fileId: string): Promise<FileRecord | null> {
  return getOwned<FileRecord>(COLLECTIONS.files, fileId, ownerId);
}

/**
 * Walks `parentId` upward. A malformed document that points at itself, or at a
 * cycle, stops at `MAX_TRAIL_HOPS` instead of hanging the render.
 */
export function buildTrail(
  folderId: string | null,
  foldersById: Map<string, Folder>,
): Folder[] {
  const chain: Folder[] = [];
  const seen = new Set<string>();
  let cursor = folderId;

  while (cursor && chain.length < MAX_TRAIL_HOPS) {
    if (seen.has(cursor)) break;
    const folder = foldersById.get(cursor);
    if (!folder) break;
    seen.add(cursor);
    chain.unshift(folder);
    cursor = folder.parentId;
  }

  return chain;
}

/** Parent-first read of one folder's ancestors; used when a document id is all we have. */
export async function getFolderTrail(ownerId: string, folderId: string): Promise<Folder[]> {
  const chain: Folder[] = [];
  const seen = new Set<string>();
  let current = await getFolderOrNull(ownerId, folderId);

  while (current && chain.length < MAX_TRAIL_HOPS) {
    if (seen.has(current.id)) break;
    seen.add(current.id);
    chain.unshift(current);
    const parentId = current.parentId;
    if (!parentId) break;
    current = await getFolderOrNull(ownerId, parentId);
  }

  return chain;
}

/**
 * Exact file listing for a known set of folders. Destructive paths use this
 * instead of the bounded vault scan: "delete everything inside" must not miss a
 * file just because the vault has more rows than the browse cap.
 */
export async function listFilesInFolders(
  ownerId: string,
  folderIds: string[],
): Promise<FileRecord[]> {
  const rows: FileRecord[] = [];
  const cursorGuard = Math.ceil(MAX_FILES_SCANNED / PAGE_SIZE) + 1;

  for (let start = 0; start < folderIds.length; start += 10) {
    let cursor: string | null = null;
    for (let page = 0; page < cursorGuard; page += 1) {
      const result: Page<FileRecord> = await listOwned<FileRecord>(COLLECTIONS.files, ownerId, {
        where: [["folderId", "in", folderIds.slice(start, start + 10)]],
        orderBy: "createdAt",
        limit: PAGE_SIZE,
        cursor,
      });
      rows.push(...result.rows);
      cursor = result.nextCursor;
      if (!cursor) break;
    }
  }

  return rows;
}

/** The folders and files a cascading folder delete would remove, read exactly. */
export async function getFolderSubtree(
  ownerId: string,
  folderId: string,
): Promise<{ folders: Folder[]; files: FileRecord[] }> {
  const folders = await listAllFolders(ownerId);
  const { folders: descendants } = collectSubtree(folderId, folders, []);
  const files = await listFilesInFolders(
    ownerId,
    descendants.map((folder) => folder.id),
  );
  return { folders: descendants, files };
}

/**
 * Everything that would disappear with a folder: the folder itself, every
 * descendant folder, and every file inside them. Feeds both the confirmation
 * copy and the cascading delete, so the number the owner reads is the number the
 * action removes.
 */
export function collectSubtree(
  folderId: string,
  folders: Folder[],
  files: FileRecord[],
): { folders: Folder[]; files: FileRecord[] } {
  const childMap = new Map<string, Folder[]>();
  for (const folder of folders) {
    if (!folder.parentId) continue;
    const siblings = childMap.get(folder.parentId) ?? [];
    siblings.push(folder);
    childMap.set(folder.parentId, siblings);
  }

  const included = new Set<string>();
  const queue = [folderId];
  while (queue.length > 0) {
    const id = queue.shift();
    if (!id || included.has(id)) continue;
    included.add(id);
    for (const child of childMap.get(id) ?? []) queue.push(child.id);
  }

  return {
    folders: folders.filter((folder) => included.has(folder.id)),
    files: files.filter((file) => file.folderId !== null && included.has(file.folderId)),
  };
}

export async function getStorageUsage(ownerId: string): Promise<StorageUsage> {
  const [usedBytes, archivedBytes, fileCount, settings] = await Promise.all([
    sumOwned(COLLECTIONS.files, ownerId, "sizeBytes", [["archived", "==", false]]),
    sumOwned(COLLECTIONS.files, ownerId, "sizeBytes", [["archived", "==", true]]),
    countOwned(COLLECTIONS.files, ownerId),
    getWorkspaceSettings(ownerId),
  ]);

  return {
    usedBytes,
    archivedBytes,
    quotaBytes: settings.storageQuotaBytes,
    fileCount,
    percentUsed: percent(usedBytes, settings.storageQuotaBytes),
    freeBytes: Math.max(0, settings.storageQuotaBytes - usedBytes),
    overQuota: usedBytes > settings.storageQuotaBytes,
  };
}

function displayName(value: string): string {
  return value.toLowerCase();
}

function compareFiles(sort: VaultSort): (a: FileRecord, b: FileRecord) => number {
  switch (sort) {
    case "name":
      return (a, b) => displayName(a.name).localeCompare(displayName(b.name));
    case "newest":
      return (a, b) => b.createdAt.localeCompare(a.createdAt);
    case "oldest":
      return (a, b) => a.createdAt.localeCompare(b.createdAt);
    case "updated":
      return (a, b) => b.updatedAt.localeCompare(a.updatedAt);
    case "largest":
      return (a, b) => b.sizeBytes - a.sizeBytes;
    case "smallest":
      return (a, b) => a.sizeBytes - b.sizeBytes;
  }
}

function matchesQuery(file: FileRecord, needle: string): boolean {
  if (!needle) return true;
  const name = displayName(file.name);
  if (name.includes(needle)) return true;
  if (displayName(file.description ?? "").includes(needle)) return true;
  return (file.tags ?? []).some((tag) => displayName(tag).includes(needle));
}

function folderMatches(folder: Folder, needle: string): boolean {
  if (!needle) return true;
  return (
    displayName(folder.name).includes(needle) ||
    displayName(folder.description ?? "").includes(needle)
  );
}

export async function getVaultSnapshot(ownerId: string, read: VaultRead): Promise<VaultSnapshot> {
  const [folderScan, fileScan, storage] = await Promise.all([
    scan<Folder>(COLLECTIONS.folders, ownerId, MAX_FOLDERS_SCANNED),
    scan<FileRecord>(COLLECTIONS.files, ownerId, MAX_FILES_SCANNED),
    getStorageUsage(ownerId),
  ]);

  const folders = folderScan.rows;
  const files = fileScan.rows;
  const foldersById = new Map(folders.map((folder) => [folder.id, folder]));
  const needle = read.query.trim().toLowerCase();

  const stats: Record<string, FolderStats> = {};
  const bump = (key: string, bytes: number) => {
    const entry = stats[key] ?? { files: 0, bytes: 0 };
    entry.files += 1;
    entry.bytes += bytes;
    stats[key] = entry;
  };

  for (const file of files) {
    if (file.archived) continue;
    bump(file.folderId ?? ROOT_FOLDER_KEY, file.sizeBytes);
  }

  // Recursive totals: seed with the direct numbers, then fold each folder into
  // its parent deepest-first, which needs no recursion and tolerates cycles.
  const subtree = new Map<string, SubtreeStats>();
  const folderDepth = new Map<string, number>();
  for (const folder of folders) {
    folderDepth.set(folder.id, buildTrail(folder.id, foldersById).length);
    subtree.set(folder.id, { folders: 0, files: stats[folder.id]?.files ?? 0, bytes: stats[folder.id]?.bytes ?? 0 });
  }
  const byDepth = [...folderDepth.entries()].sort((a, b) => b[1] - a[1]);
  for (const [id, depth] of byDepth) {
    if (depth <= 1) continue;
    const own = subtree.get(id);
    const parentId = foldersById.get(id)?.parentId;
    if (!own || !parentId) continue;
    const parent = subtree.get(parentId);
    if (!parent) continue;
    parent.folders += own.folders + 1;
    parent.files += own.files;
    parent.bytes += own.bytes;
  }

  const current = read.folderId ? (foldersById.get(read.folderId) ?? null) : null;
  const active = files.filter((file) => !file.archived);
  const sortedFolders = [...folders].sort((a, b) =>
    displayName(a.name).localeCompare(displayName(b.name)),
  );

  let visibleFolders: Folder[] = [];
  let visibleFiles: FileRecord[] = [];

  if (needle) {
    // A search is vault-wide on purpose: an owner looking for a contract should
    // not have to know which folder they put it in.
    visibleFolders = sortedFolders.filter((folder) => folderMatches(folder, needle));
    visibleFiles = active.filter((file) => matchesQuery(file, needle));
  } else if (read.view === "favorites") {
    visibleFiles = active.filter((file) => file.favorite);
  } else if (read.view === "archived") {
    visibleFiles = files.filter((file) => file.archived);
  } else if (read.view === "recent") {
    visibleFiles = [...active].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 40);
  } else {
    visibleFolders = sortedFolders.filter((folder) => folder.parentId === read.folderId);
    visibleFiles = active.filter((file) => (file.folderId ?? null) === read.folderId);
  }

  if (read.view !== "recent" || needle) visibleFiles.sort(compareFiles(read.sort));

  return {
    folders: visibleFolders,
    allFolders: sortedFolders,
    files: visibleFiles.map((file) =>
      toVaultFileItem(
        file,
        file.folderId ? (foldersById.get(file.folderId)?.name ?? "Unfiled") : null,
      ),
    ),
    trail: buildTrail(read.folderId, foldersById),
    current,
    stats,
    subtree: Object.fromEntries(subtree.entries()),
    storage,
    view: read.view,
    query: read.query,
    sort: read.sort,
    totalFolders: folders.length,
    totalFiles: storage.fileCount,
    truncated: folderScan.truncated || fileScan.truncated,
  };
}
