"use server";

import { redirect } from "next/navigation";
// Route hrefs are cast to `Route` because the generated route type list is rebuilt
// at build time and does not yet include these pages.
import type { Route } from "next";
import { requireOwnerApi } from "@/lib/auth/dal";
import {
  arrayRemove,
  arrayUnion,
  createOwned,
  deleteOwned,
  getOwned,
  requireOwned,
  updateOwned,
} from "@/lib/data/firestore";
import { CACHE_TAGS, invalidate } from "@/lib/data/tags";
import {
  JOURNAL_PAGE_SIZE,
  isDayKey,
  journalDocId,
  listEntries,
  searchEntries,
  todayKey,
  type JournalListItem,
} from "@/lib/data/journal";
import { fail, guard, ok, raw, str, type ActionResult } from "@/lib/actions/kit";
import { journalInputSchema } from "@/lib/validation/entities";
import { parseTags } from "@/lib/utils";
import { COLLECTIONS, type JournalEntry } from "@/types/models";

/**
 * The journal is the private half of the workspace: these actions are the only
 * way a day is written, each one re-reads the session rather than trusting the
 * page that rendered the form, and no route under /dashboard/journal is
 * reachable without a valid owner cookie.
 *
 * One entry per Asia/Manila day is structural, not advisory — the document id is
 * derived from the date — so an upsert cannot split a day in two under a race.
 */

export async function saveEntry(formData: FormData): Promise<ActionResult<{ id: string }>> {
  const result = await guard(async () => {
    const owner = await requireOwnerApi();
    const submitted = str(formData, "entryDate") || todayKey();
    const editingId = str(formData, "entryId");

    if (!isDayKey(submitted)) {
      return fail("Pick a real date for this entry.", { entryDate: ["Use a date like 2026-01-31"] });
    }

    const parsed = journalInputSchema.parse({
      entryDate: submitted,
      title: str(formData, "title"),
      html: raw(formData, "html"),
      markdown: raw(formData, "markdown"),
      tags: str(formData, "tags"),
      mood: str(formData, "mood") || null,
    });

    const targetId = journalDocId(owner.uid, parsed.entryDate);
    const editing = editingId
      ? await getOwned<JournalEntry>(COLLECTIONS.journal, editingId, owner.uid)
      : null;
    const occupant = await getOwned<JournalEntry>(COLLECTIONS.journal, targetId, owner.uid);

    // Changing the date moves the entry. It never merges into a day that already
    // has one, because that would quietly discard what was written there.
    if (editing && editing.id !== targetId && occupant) {
      return fail("That day already has an entry. Merge them by hand first.", {
        entryDate: ["One entry per day"],
      });
    }

    const payload = {
      entryDate: parsed.entryDate,
      title: parsed.title,
      markdown: parsed.markdown,
      // The editor emits html only while typing, so an untouched body keeps what
      // is stored. Markdown remains the record of truth either way.
      html: parsed.html || occupant?.html || "",
      tags: parseTags(parsed.tags),
      mood: parsed.mood ?? null,
    };

    if (occupant) {
      await updateOwned(COLLECTIONS.journal, targetId, owner.uid, payload);
    } else {
      await createOwned(COLLECTIONS.journal, owner.uid, payload, targetId);
    }

    if (editing && editing.id !== targetId) {
      await deleteOwned(COLLECTIONS.journal, editing.id, owner.uid);
    }

    invalidate(CACHE_TAGS.journal, CACHE_TAGS.overview);
    return ok({ id: targetId });
  });

  if (result.ok) redirect(`/dashboard/journal/${result.data.id}` as Route);
  return result;
}

export async function deleteEntry(formData: FormData): Promise<ActionResult> {
  const result = await guard(async () => {
    const owner = await requireOwnerApi();
    await deleteOwned(COLLECTIONS.journal, str(formData, "entryId"), owner.uid);
    invalidate(CACHE_TAGS.journal, CACHE_TAGS.overview);
    return ok();
  });

  if (result.ok) redirect("/dashboard/journal" as Route);
  return result;
}

export async function addEntryTag(
  entryId: string,
  tag: string,
): Promise<ActionResult<{ tags: string[] }>> {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const [value] = parseTags(tag);
    if (!value) return fail("Add a tag with at least one character.", { tag: ["Tag is required"] });

    await requireOwned(COLLECTIONS.journal, entryId, owner.uid);
    await updateOwned(COLLECTIONS.journal, entryId, owner.uid, { tags: arrayUnion(value) });
    invalidate(CACHE_TAGS.journal);

    const fresh = await requireOwned<JournalEntry>(COLLECTIONS.journal, entryId, owner.uid);
    return ok({ tags: fresh.tags ?? [] });
  });
}

export async function removeEntryTag(
  entryId: string,
  tag: string,
): Promise<ActionResult<{ tags: string[] }>> {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const [value] = parseTags(tag);
    if (!value) return fail("That tag is not on this entry.");

    await requireOwned(COLLECTIONS.journal, entryId, owner.uid);
    await updateOwned(COLLECTIONS.journal, entryId, owner.uid, { tags: arrayRemove(value) });
    invalidate(CACHE_TAGS.journal);

    const fresh = await requireOwned<JournalEntry>(COLLECTIONS.journal, entryId, owner.uid);
    return ok({ tags: fresh.tags ?? [] });
  });
}

export type JournalPageRequest = {
  year?: number;
  month?: number;
  cursor?: string | null;
};

export type JournalPageResponse = { items: JournalListItem[]; nextCursor: string | null };

/** Next page of the month list, for the Load more control. */
export async function loadMoreEntries(
  request: JournalPageRequest,
): Promise<ActionResult<JournalPageResponse>> {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const page = await listEntries(owner.uid, {
      year: request.year,
      month: request.month,
      cursor: request.cursor,
      limit: JOURNAL_PAGE_SIZE,
    });
    return ok({ items: page.rows, nextCursor: page.nextCursor });
  });
}

/** Search is a filtered read of a bounded recent window, never an index lookup. */
export async function searchJournal(query: string): Promise<ActionResult<JournalPageResponse>> {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const found = await searchEntries(owner.uid, query);
    return ok({ items: found.rows, nextCursor: null });
  });
}
