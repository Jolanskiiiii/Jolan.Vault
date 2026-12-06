import "server-only";

import { listOwned, type Page } from "@/lib/data/firestore";
import { db } from "@/lib/firebase/admin";
import { COLLECTIONS, type ContactMessage, type ContactStatus } from "@/types/models";

/**
 * Reads for the contact inbox. They live here rather than in `lib/data` because
 * the module boundary for this feature is the inbox itself; every read still goes
 * through the owner-scoped helpers in `lib/data/firestore.ts`.
 */
export const MESSAGE_PAGE_SIZE = 25;

export async function listMessages(
  ownerId: string,
  options: { status?: ContactStatus | null; cursor?: string | null } = {},
): Promise<Page<ContactMessage>> {
  return listOwned<ContactMessage>(COLLECTIONS.messages, ownerId, {
    orderBy: "createdAt",
    descending: true,
    limit: MESSAGE_PAGE_SIZE,
    cursor: options.cursor ?? null,
    where: options.status ? [["status", "==", options.status]] : [],
  });
}

export async function countMessagesByStatus(
  ownerId: string,
  status: ContactStatus,
): Promise<number> {
  const snapshot = await db()
    .collection(COLLECTIONS.messages)
    .where("ownerId", "==", ownerId)
    .where("status", "==", status)
    .count()
    .get();
  return snapshot.data().count;
}

export type MessageCounts = Record<ContactStatus, number> & { total: number };

/**
 * Counts come from aggregates instead of a page of rows, so the unread number in
 * the heading describes the whole inbox rather than the newest 25.
 */
export async function messageStatusCounts(ownerId: string): Promise<MessageCounts> {
  const statuses: ContactStatus[] = ["New", "Read", "Archived"];
  const counts = await Promise.all(
    statuses.map((status) => countMessagesByStatus(ownerId, status)),
  );

  return {
    New: counts[0] ?? 0,
    Read: counts[1] ?? 0,
    Archived: counts[2] ?? 0,
    total: counts.reduce((sum, count) => sum + count, 0),
  };
}

/** Ids of every message in a status, newest first, for the bulk actions. */
export async function listMessageIds(
  ownerId: string,
  status: ContactStatus,
  max = 500,
): Promise<string[]> {
  const ids: string[] = [];
  let cursor: string | null = null;

  for (let page = 0; page < Math.ceil(max / MESSAGE_PAGE_SIZE); page += 1) {
    const result: Page<ContactMessage> = await listOwned<ContactMessage>(
      COLLECTIONS.messages,
      ownerId,
      {
        orderBy: "createdAt",
        descending: true,
        limit: MESSAGE_PAGE_SIZE,
        cursor,
        where: [["status", "==", status]],
      },
    );
    ids.push(...result.rows.map((row: ContactMessage) => row.id));
    if (!result.nextCursor || ids.length >= max) break;
    cursor = result.nextCursor;
  }

  return ids.slice(0, max);
}
