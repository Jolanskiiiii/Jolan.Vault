import "server-only";

import type { Query } from "firebase-admin/firestore";
import { db } from "@/lib/firebase/admin";
import { getOwned, listOwned, type ListOptions, type Page } from "@/lib/data/firestore";
import {
  COLLECTIONS,
  RESOURCE_STATUSES,
  type FileRecord,
  type Resource,
  type ResourceStatus,
} from "@/types/models";
import { formatBytes, parseTags } from "@/lib/utils";

/**
 * These reads run at request time on purpose. The Learning Hub filters on
 * `?status=`, `?category=`, `?tag=` and `?q=`, so each combination would be its
 * own cache entry, and the workspace layout already blocks on the session. The
 * mutations still call `invalidate()` because other modules read these documents
 * through tagged, cached getters.
 */

/** Firestore allows one inequality per query, so every filter below is an
 * equality clause and text search happens in code over a bounded set. */
const BROWSE_LIMIT = 200;
const SCAN_CEILING = 1000;
const SCAN_MAX_PAGES = 5;

export type ResourceOrder = "recent" | "oldest" | "title";

export type ResourceFilter = {
  status?: ResourceStatus | null;
  categoryId?: string | null;
  tag?: string | null;
  favorite?: boolean | null;
  q?: string | null;
  order?: ResourceOrder;
  limit?: number;
};

export type ResourceStatusCounts = {
  total: number;
  counts: Record<ResourceStatus, number>;
};

/** Every figure is a document count; nothing here is estimated or defaulted. */
export type LearningProgress = {
  toLearn: number;
  learning: number;
  completed: number;
  archived: number;
  /** The three active stages: Archived items are set aside, not unfinished. */
  tracked: number;
  /** Completed ÷ tracked, rounded. Zero when the hub holds nothing trackable. */
  rate: number;
};

export type TagCount = { tag: string; count: number };

export type FileOption = {
  id: string;
  name: string;
  contentType: string;
  sizeBytes: number;
  sizeLabel: string;
};

const ORDER: Record<ResourceOrder, { orderBy: string; descending: boolean }> = {
  recent: { orderBy: "updatedAt", descending: true },
  oldest: { orderBy: "createdAt", descending: false },
  title: { orderBy: "title", descending: false },
};

export function isResourceStatus(value: unknown): value is ResourceStatus {
  return typeof value === "string" && (RESOURCE_STATUSES as readonly string[]).includes(value);
}

/** A search parameter may arrive repeated; the first valid stage wins. */
export function readStatusParam(value: string | string[] | undefined): ResourceStatus | null {
  const single = Array.isArray(value) ? value[0] : value;
  return isResourceStatus(single) ? single : null;
}

export function readTagParam(value: string | string[] | undefined): string | null {
  const single = Array.isArray(value) ? value[0] : value;
  return parseTags(single)[0] ?? null;
}

export function readIdParam(value: string | string[] | undefined): string | null {
  const single = Array.isArray(value) ? value[0] : value;
  const trimmed = (single ?? "").trim();
  return trimmed || null;
}

export function readFavoriteParam(value: string | string[] | undefined): boolean | null {
  const single = Array.isArray(value) ? value[0] : value;
  if (single === "1" || single === "true") return true;
  if (single === "0" || single === "false") return false;
  return null;
}

export function readOrderParam(value: string | string[] | undefined): ResourceOrder {
  const single = Array.isArray(value) ? value[0] : value;
  return single === "oldest" || single === "title" ? single : "recent";
}

export function readTextParam(value: string | string[] | undefined): string | null {
  const single = Array.isArray(value) ? value[0] : value;
  const trimmed = (single ?? "").trim().slice(0, 120);
  return trimmed || null;
}

function matchesSearch(resource: Resource, term: string): boolean {
  const haystack = [
    resource.title,
    resource.summary,
    resource.url ?? "",
    resource.tags.join(" "),
  ]
    .join(" ")
    .toLowerCase();
  return term.split(/\s+/).filter(Boolean).every((word) => haystack.includes(word));
}

function equalityClauses(filter: ResourceFilter): ListOptions["where"] {
  const where: NonNullable<ListOptions["where"]> = [];
  if (filter.status) where.push(["status", "==", filter.status]);
  if (filter.categoryId) where.push(["categoryId", "==", filter.categoryId]);
  if (typeof filter.favorite === "boolean") where.push(["favorite", "==", filter.favorite]);
  if (filter.tag) where.push(["tags", "array-contains", filter.tag]);
  return where;
}

/**
 * The list a page renders. Text search runs in code, so it covers the most
 * recently touched `limit` documents rather than pretending to scan the whole
 * collection; the filter chips and counts above the list are whole-collection
 * numbers.
 */
export async function listResources(
  ownerId: string,
  filter: ResourceFilter = {},
): Promise<Resource[]> {
  const { orderBy, descending } = ORDER[filter.order ?? "recent"];
  const { rows } = await listOwned<Resource>(COLLECTIONS.resources, ownerId, {
    where: equalityClauses(filter),
    orderBy,
    descending,
    limit: Math.min(filter.limit ?? BROWSE_LIMIT, BROWSE_LIMIT),
  });

  const term = (filter.q ?? "").trim().toLowerCase();
  if (!term) return rows;
  return rows.filter((resource) => matchesSearch(resource, term));
}

/** Columns for the board view: one bounded read per stage, not four scans. */
export async function getResourcesByStatus(
  ownerId: string,
  filter: ResourceFilter = {},
): Promise<Record<ResourceStatus, Resource[]>> {
  const entries = await Promise.all(
    RESOURCE_STATUSES.map(async (status) => {
      const rows = await listResources(ownerId, { ...filter, status });
      return [status, rows] as const;
    }),
  );
  return Object.fromEntries(entries) as Record<ResourceStatus, Resource[]>;
}

async function countResources(ownerId: string, extra: Array<[string, unknown]> = []): Promise<number> {
  let query: Query = db().collection(COLLECTIONS.resources).where("ownerId", "==", ownerId);
  for (const [field, value] of extra) {
    query = query.where(field, "==", value as never);
  }
  const snapshot = await query.count().get();
  return snapshot.data().count;
}

/**
 * Aggregate counts over the real documents. `listOwned` caps a page at 200 rows,
 * so the numbers on the status row are never "how many rows this page returned".
 */
export async function getResourceStatusCounts(ownerId: string): Promise<ResourceStatusCounts> {
  const entries = await Promise.all(
    RESOURCE_STATUSES.map(async (status) => {
      const count = await countResources(ownerId, [["status", status]]);
      return [status, count] as const;
    }),
  );
  const counts = Object.fromEntries(entries) as Record<ResourceStatus, number>;
  const total = RESOURCE_STATUSES.reduce((sum, status) => sum + counts[status], 0);
  return { total, counts };
}

/**
 * Turns status counts into the one progress figure the hub shows. Pure, so a page
 * that already holds the counts does not pay for a second round of aggregates.
 */
export function describeProgress(counts: ResourceStatusCounts): LearningProgress {
  const tracked = counts.counts.ToLearn + counts.counts.Learning + counts.counts.Completed;
  return {
    toLearn: counts.counts.ToLearn,
    learning: counts.counts.Learning,
    completed: counts.counts.Completed,
    archived: counts.counts.Archived,
    tracked,
    rate: tracked === 0 ? 0 : Math.round((counts.counts.Completed / tracked) * 100),
  };
}

export async function getLearningProgress(ownerId: string): Promise<LearningProgress> {
  return describeProgress(await getResourceStatusCounts(ownerId));
}

async function scanResources(ownerId: string): Promise<Resource[]> {
  const collected: Resource[] = [];
  let cursor: string | null = null;

  for (let page = 0; page < SCAN_MAX_PAGES; page += 1) {
    const result: Page<Resource> = await listOwned<Resource>(COLLECTIONS.resources, ownerId, {
      orderBy: "updatedAt",
      descending: true,
      limit: BROWSE_LIMIT,
      cursor,
    });
    collected.push(...result.rows);
    if (!result.nextCursor || collected.length >= SCAN_CEILING) break;
    cursor = result.nextCursor;
  }

  return collected.slice(0, SCAN_CEILING);
}

/**
 * Tag tallies come from at most the newest 1000 documents — a deliberate ceiling
 * on a paginated scan, not a claim about the whole collection when the vault
 * grows past it.
 */
export async function listResourceTags(ownerId: string): Promise<TagCount[]> {
  const rows = await scanResources(ownerId);
  const tally = new Map<string, number>();
  for (const resource of rows) {
    for (const tag of parseTags(resource.tags)) {
      tally.set(tag, (tally.get(tag) ?? 0) + 1);
    }
  }
  return [...tally.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

export async function getResource(ownerId: string, resourceId: string): Promise<Resource | null> {
  return getOwned<Resource>(COLLECTIONS.resources, resourceId, ownerId);
}

/** Vault files are read only to offer a link target; nothing here writes them. */
export async function listFileOptions(ownerId: string): Promise<FileOption[]> {
  const { rows } = await listOwned<FileRecord>(COLLECTIONS.files, ownerId, {
    where: [["archived", "==", false]],
    orderBy: "name",
    limit: BROWSE_LIMIT,
  });

  return rows.map((file) => ({
    id: file.id,
    name: file.name,
    contentType: file.contentType || "file",
    sizeBytes: file.sizeBytes,
    sizeLabel: formatBytes(file.sizeBytes),
  }));
}

export async function getFileOption(ownerId: string, fileId: string): Promise<FileOption | null> {
  const file = await getOwned<FileRecord>(COLLECTIONS.files, fileId, ownerId);
  if (!file) return null;
  return {
    id: file.id,
    name: file.name,
    contentType: file.contentType || "file",
    sizeBytes: file.sizeBytes,
    sizeLabel: formatBytes(file.sizeBytes),
  };
}
