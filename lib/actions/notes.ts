"use server";

import { redirect } from "next/navigation";
// The route type list is generated at build time; these routes are newer than the
// last generated copy, so the hrefs carry the same `Route` cast the rest of the
// workspace uses.
import type { Route } from "next";
import { requireOwnerApi } from "@/lib/auth/dal";
import {
  arrayRemove,
  arrayUnion,
  deleteOwned,
  nowIso,
  requireOwned,
  updateOwned,
  createOwned,
} from "@/lib/data/firestore";
import { CACHE_TAGS, invalidate } from "@/lib/data/tags";
import {
  NOTES_PAGE_SIZE,
  listNotes,
  searchNotes,
  toNoteListItem,
  type NoteListItem,
  type NoteSort,
} from "@/lib/data/notes";
import { ok, fail, guard, raw, str, bool, list, type ActionResult } from "@/lib/actions/kit";
import { noteInputSchema } from "@/lib/validation/entities";
import { parseTags } from "@/lib/utils";
import { COLLECTIONS, type Category, type Note } from "@/types/models";

/**
 * Every action re-reads the session instead of trusting the page that rendered
 * the form, and takes an id plus the owner's change rather than a record. The
 * stored document decides everything else.
 *
 * `redirect` throws to interrupt the action, and `guard` turns thrown errors
 * into safe client messages, so the redirect always happens after the guarded
 * write returns — never inside it.
 */

const SORTS: NoteSort[] = ["updated", "created", "title"];

function readSort(value: string): NoteSort {
  return (SORTS as string[]).includes(value) ? (value as NoteSort) : "updated";
}

async function loadNote(noteId: string, uid: string): Promise<Note> {
  return requireOwned<Note>(COLLECTIONS.notes, noteId, uid);
}

function touch(patch: Record<string, unknown>): Record<string, unknown> {
  return { ...patch, updatedAt: nowIso() };
}

function notePayload(input: ReturnType<typeof noteInputSchema.parse>) {
  return {
    title: input.title,
    markdown: input.markdown,
    html: input.html,
    categoryId: input.categoryId ?? null,
    projectId: input.projectId ?? null,
    tags: parseTags(input.tags),
    favorite: input.favorite,
  };
}

type Checked = { value: string | null } | { error: string };

/**
 * A note may only point at a category the owner created for notes. A missing
 * document becomes the guard's "no longer exists" line; a wrong kind gets a
 * message the form can show against the picker.
 */
async function checkedCategory(ownerId: string, categoryId: string | null): Promise<Checked> {
  if (!categoryId) return { value: null };
  const category = await requireOwned<Category>(COLLECTIONS.categories, categoryId, ownerId);
  if (category.kind !== "note") {
    return { error: "That category belongs to another part of the workspace." };
  }
  return { value: categoryId };
}

async function assertProject(ownerId: string, projectId: string | null): Promise<string | null> {
  if (!projectId) return null;
  await requireOwned(COLLECTIONS.projects, projectId, ownerId);
  return projectId;
}

export async function createNote(formData: FormData): Promise<ActionResult<{ id: string }>> {
  const result = await guard(async () => {
    const owner = await requireOwnerApi();
    const parsed = noteInputSchema.parse({
      title: str(formData, "title"),
      html: raw(formData, "html"),
      markdown: raw(formData, "markdown"),
      categoryId: str(formData, "categoryId") || null,
      projectId: str(formData, "projectId") || null,
      tags: list(formData, "tags"),
      favorite: bool(formData, "favorite"),
    });

    const chosen = await checkedCategory(owner.uid, parsed.categoryId ?? null);
    if ("error" in chosen) return fail(chosen.error, { categoryId: [chosen.error] });
    const projectId = await assertProject(owner.uid, parsed.projectId ?? null);

    const id = await createOwned(COLLECTIONS.notes, owner.uid, {
      ...notePayload(parsed),
      categoryId: chosen.value,
      projectId,
    });

    invalidate(CACHE_TAGS.notes, CACHE_TAGS.overview);
    return ok({ id });
  });

  if (result.ok) redirect(`/dashboard/notes/${result.data.id}` as Route);
  return result;
}

/** Explicit save: the form calls this on submit, never on keystroke. */
export async function updateNote(formData: FormData): Promise<ActionResult<{ note: NoteListItem }>> {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const noteId = str(formData, "noteId");
    const existing = await loadNote(noteId, owner.uid);

    const parsed = noteInputSchema.parse({
      title: str(formData, "title"),
      html: raw(formData, "html") || existing.html,
      markdown: raw(formData, "markdown"),
      categoryId: str(formData, "categoryId") || null,
      projectId: str(formData, "projectId") || null,
      tags: list(formData, "tags"),
      favorite: bool(formData, "favorite"),
    });

    const chosen = await checkedCategory(owner.uid, parsed.categoryId ?? null);
    if ("error" in chosen) return fail(chosen.error, { categoryId: [chosen.error] });
    const projectId = await assertProject(owner.uid, parsed.projectId ?? null);

    await updateOwned(COLLECTIONS.notes, noteId, owner.uid, {
      ...notePayload(parsed),
      categoryId: chosen.value,
      projectId,
    });

    const fresh = await loadNote(noteId, owner.uid);
    invalidate(CACHE_TAGS.notes, CACHE_TAGS.overview);
    return ok({ note: toNoteListItem(fresh) });
  });
}

export async function deleteNote(formData: FormData): Promise<ActionResult> {
  const result = await guard(async () => {
    const owner = await requireOwnerApi();
    const noteId = str(formData, "noteId");
    await deleteOwned(COLLECTIONS.notes, noteId, owner.uid);
    invalidate(CACHE_TAGS.notes, CACHE_TAGS.overview);
    return ok();
  });

  if (result.ok) redirect("/dashboard/notes" as Route);
  return result;
}

/** The new value is derived from the stored document, not from the client. */
export async function toggleNoteFavorite(
  noteId: string,
): Promise<ActionResult<{ favorite: boolean }>> {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const note = await loadNote(noteId, owner.uid);
    const favorite = !note.favorite;
    await updateOwned(COLLECTIONS.notes, noteId, owner.uid, touch({ favorite }));
    invalidate(CACHE_TAGS.notes, CACHE_TAGS.overview);
    return ok({ favorite });
  });
}

export async function setNoteCategory(
  noteId: string,
  categoryId: string | null,
): Promise<ActionResult<{ categoryId: string | null }>> {
  return guard(async () => {
    const owner = await requireOwnerApi();
    await loadNote(noteId, owner.uid);
    const chosen = await checkedCategory(owner.uid, categoryId);
    if ("error" in chosen) return fail(chosen.error);
    await updateOwned(COLLECTIONS.notes, noteId, owner.uid, touch({ categoryId: chosen.value }));
    invalidate(CACHE_TAGS.notes, CACHE_TAGS.overview);
    return ok({ categoryId: chosen.value });
  });
}

export async function linkNoteProject(
  noteId: string,
  projectId: string | null,
): Promise<ActionResult<{ projectId: string | null }>> {
  return guard(async () => {
    const owner = await requireOwnerApi();
    await loadNote(noteId, owner.uid);
    const value = await assertProject(owner.uid, projectId);
    await updateOwned(COLLECTIONS.notes, noteId, owner.uid, touch({ projectId: value }));
    invalidate(CACHE_TAGS.notes, CACHE_TAGS.overview);
    return ok({ projectId: value });
  });
}

export async function addNoteTag(
  noteId: string,
  tag: string,
): Promise<ActionResult<{ tags: string[] }>> {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const [value] = parseTags(tag);
    if (!value) return fail("Add a tag with at least one character.", { tag: ["Tag is required"] });

    await loadNote(noteId, owner.uid);
    await updateOwned(COLLECTIONS.notes, noteId, owner.uid, { tags: arrayUnion(value) });
    invalidate(CACHE_TAGS.notes);

    const fresh = await loadNote(noteId, owner.uid);
    return ok({ tags: fresh.tags ?? [] });
  });
}

export async function removeNoteTag(
  noteId: string,
  tag: string,
): Promise<ActionResult<{ tags: string[] }>> {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const [value] = parseTags(tag);
    if (!value) return fail("That tag is not on this note.");

    await loadNote(noteId, owner.uid);
    await updateOwned(COLLECTIONS.notes, noteId, owner.uid, { tags: arrayRemove(value) });
    invalidate(CACHE_TAGS.notes);

    const fresh = await loadNote(noteId, owner.uid);
    return ok({ tags: fresh.tags ?? [] });
  });
}

export type NotePageRequest = {
  sort?: string;
  categoryId?: string | null;
  tag?: string | null;
  projectId?: string | null;
  favorite?: boolean;
  query?: string | null;
  cursor?: string | null;
};

export type NotePageResponse = { items: NoteListItem[]; nextCursor: string | null };

/**
 * The next page of the list, for the Load more control. Filters arrive as plain
 * values and are re-validated here; ownership comes from the session.
 */
export async function loadMoreNotes(
  request: NotePageRequest,
): Promise<ActionResult<NotePageResponse>> {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const filters = {
      sort: readSort(request.sort ?? ""),
      categoryId: request.categoryId ?? null,
      tag: request.tag ?? null,
      projectId: request.projectId ?? null,
      favorite: Boolean(request.favorite),
      cursor: request.cursor ?? null,
      limit: NOTES_PAGE_SIZE,
    };

    const query = (request.query ?? "").trim();
    if (query) {
      const found = await searchNotes(owner.uid, query, filters);
      return ok({ items: found.rows, nextCursor: null });
    }

    const page = await listNotes(owner.uid, filters);
    return ok({ items: page.rows, nextCursor: page.nextCursor });
  });
}
