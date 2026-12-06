"use server";

import { fail, guard, ok } from "@/lib/actions/kit";
import type { ActionResult } from "@/lib/actions/kit";
import { requireOwnerApi } from "@/lib/auth/dal";
import { deleteOwned, getOwned, nowIso } from "@/lib/data/firestore";
import { db } from "@/lib/firebase/admin";
import { CACHE_TAGS, invalidate } from "@/lib/data/tags";
import { messageStatusSchema } from "@/lib/validation/entities";
import { COLLECTIONS, type ContactMessage, type ContactStatus } from "@/types/models";
import { listMessageIds } from "@/components/inbox/queries";

/**
 * Inbox mutations. This module lives under `components/inbox/` on purpose: the
 * agreed file boundary for this feature adds no new `lib/actions` file, and a
 * Server Action module is valid anywhere in the tree.
 */
async function loadOwnedMessage(
  uid: string,
  id: string,
): Promise<ContactMessage | null> {
  if (!id.trim()) return null;
  return getOwned<ContactMessage>(COLLECTIONS.messages, id, uid);
}

export async function setMessageStatus(
  id: string,
  status: string,
): Promise<ActionResult<ContactStatus>> {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const message = await loadOwnedMessage(owner.uid, id);
    if (!message) return fail("That message is no longer in the inbox.");

    const parsed = messageStatusSchema.safeParse(status);
    if (!parsed.success) return fail("That is not a known message status.");

    await db()
      .collection(COLLECTIONS.messages)
      .doc(message.id)
      .update({ status: parsed.data, updatedAt: nowIso() });

    invalidate(CACHE_TAGS.messages, CACHE_TAGS.overview);
    return ok(parsed.data);
  });
}

export async function deleteMessage(id: string): Promise<ActionResult> {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const message = await loadOwnedMessage(owner.uid, id);
    if (!message) return fail("That message is no longer in the inbox.");

    await deleteOwned(COLLECTIONS.messages, message.id, owner.uid);
    invalidate(CACHE_TAGS.messages, CACHE_TAGS.overview);
    return ok();
  });
}

async function bulkWrite(
  ids: string[],
  apply: (batch: ReturnType<ReturnType<typeof db>["batch"]>, id: string) => void,
): Promise<number> {
  let done = 0;
  for (let start = 0; start < ids.length; start += 400) {
    const batch = db().batch();
    for (const id of ids.slice(start, start + 400)) {
      apply(batch, id);
      done += 1;
    }
    await batch.commit();
  }
  return done;
}

export async function markAllNewAsRead(): Promise<ActionResult<number>> {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const ids = await listMessageIds(owner.uid, "New");
    if (ids.length === 0) return ok(0);

    const updatedAt = nowIso();
    const done = await bulkWrite(ids, (batch, id) =>
      batch.update(db().collection(COLLECTIONS.messages).doc(id), { status: "Read", updatedAt }),
    );

    invalidate(CACHE_TAGS.messages, CACHE_TAGS.overview);
    return ok(done);
  });
}

export async function deleteArchivedMessages(): Promise<ActionResult<number>> {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const ids = await listMessageIds(owner.uid, "Archived");
    if (ids.length === 0) return ok(0);

    const done = await bulkWrite(ids, (batch, id) =>
      batch.delete(db().collection(COLLECTIONS.messages).doc(id)),
    );

    invalidate(CACHE_TAGS.messages, CACHE_TAGS.overview);
    return ok(done);
  });
}
