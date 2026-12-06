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
import { isCodeLanguage } from "@/lib/data/snippets";
import { createOwned, deleteOwned, requireOwned, updateOwned } from "@/lib/data/firestore";
import { CACHE_TAGS, invalidate } from "@/lib/data/tags";
import { snippetInputSchema } from "@/lib/validation/entities";
import { COLLECTIONS, type Snippet } from "@/types/models";
import { parseTags } from "@/lib/utils";

/**
 * Code Library mutations.
 *
 * Stored code is data. Nothing in this module parses, evaluates, imports or
 * transforms it beyond trimming line endings, and the read side only ever hands
 * it to Shiki (which tokenises text) or to React as a text child.
 *
 * Copying is deliberately absent: it is a `navigator.clipboard` call in
 * `components/snippets/code-viewer.tsx`, so no server round trip is needed and no
 * action exists that could be coaxed into touching the document.
 *
 * Invalidations follow the project rule for every mutation: resources, snippets
 * and the shared overview tag are all cleared, and no action redirects.
 */

const CODE_CAP_MESSAGE = "Snippets stay under 40k characters.";

function issueMessage(error: ZodError): string {
  return error.issues[0]?.message ?? "Some fields need attention.";
}

function snippetValues(formData: FormData) {
  return {
    title: str(formData, "title"),
    // `raw` keeps indentation and newlines; only CRLF is normalised to LF so the
    // stored text and its highlighting stay stable across platforms.
    code: raw(formData, "code").replace(/\r\n/g, "\n"),
    language: str(formData, "language"),
    description: raw(formData, "description"),
    categoryId: nullableStr(formData, "categoryId"),
    tags: parseTags(str(formData, "tags")),
    favorite: bool(formData, "favorite"),
  };
}

/**
 * The 40k cap in `snippetInputSchema` is enforced here, on the server, on every
 * write. A client-side counter is guidance; it is never the boundary.
 */
function parseSnippet(formData: FormData) {
  const values = snippetValues(formData);
  if (values.code.length > 40_000) {
    return {
      ok: false as const,
      error: CODE_CAP_MESSAGE,
      fieldErrors: { code: [CODE_CAP_MESSAGE] },
    };
  }
  if (!isCodeLanguage(values.language)) {
    return {
      ok: false as const,
      error: "Choose a language from the list.",
      fieldErrors: { language: ["Choose a language from the list."] },
    };
  }

  const parsed = snippetInputSchema.safeParse(values);
  if (!parsed.success) {
    return { ok: false as const, error: issueMessage(parsed.error), fieldErrors: zodIssues(parsed.error) };
  }
  return { ok: true as const, data: parsed.data };
}

export async function createSnippet(formData: FormData): Promise<ActionResult<{ id: string }>> {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const input = parseSnippet(formData);
    if (!input.ok) return fail(input.error, input.fieldErrors);

    const id = await createOwned(COLLECTIONS.snippets, owner.uid, {
      title: input.data.title,
      code: input.data.code,
      language: input.data.language,
      description: input.data.description,
      categoryId: input.data.categoryId ?? null,
      tags: input.data.tags,
      favorite: input.data.favorite,
    });

    invalidate(CACHE_TAGS.resources, CACHE_TAGS.snippets, CACHE_TAGS.overview);
    return ok({ id });
  });
}

export async function updateSnippet(snippetId: string, formData: FormData): Promise<ActionResult> {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const id = String(snippetId ?? "").trim();
    if (!id) return fail("No snippet was named.");

    await requireOwned<Snippet>(COLLECTIONS.snippets, id, owner.uid);
    const input = parseSnippet(formData);
    if (!input.ok) return fail(input.error, input.fieldErrors);

    await updateOwned(COLLECTIONS.snippets, id, owner.uid, {
      title: input.data.title,
      code: input.data.code,
      language: input.data.language,
      description: input.data.description,
      categoryId: input.data.categoryId ?? null,
      tags: input.data.tags,
      favorite: input.data.favorite,
    });

    invalidate(CACHE_TAGS.resources, CACHE_TAGS.snippets, CACHE_TAGS.overview);
    return ok();
  });
}

export async function deleteSnippet(snippetId: string): Promise<ActionResult> {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const id = String(snippetId ?? "").trim();
    if (!id) return fail("No snippet was named.");

    await deleteOwned(COLLECTIONS.snippets, id, owner.uid);
    invalidate(CACHE_TAGS.resources, CACHE_TAGS.snippets, CACHE_TAGS.overview);
    return ok();
  });
}

/** The stored value is re-read and flipped, so a stale client cannot pin it. */
export async function toggleFavorite(
  formData: FormData,
): Promise<ActionResult<{ favorite: boolean }>> {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const id = str(formData, "id");
    if (!id) return fail("No snippet was named.");

    const current = await requireOwned<Snippet>(COLLECTIONS.snippets, id, owner.uid);
    const favorite = !current.favorite;
    await updateOwned(COLLECTIONS.snippets, id, owner.uid, { favorite });

    invalidate(CACHE_TAGS.resources, CACHE_TAGS.snippets, CACHE_TAGS.overview);
    return ok({ favorite });
  });
}

export async function setLanguage(
  formData: FormData,
): Promise<ActionResult<{ language: string }>> {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const id = str(formData, "id");
    if (!id) return fail("No snippet was named.");

    await requireOwned<Snippet>(COLLECTIONS.snippets, id, owner.uid);

    const language = str(formData, "language");
    if (!isCodeLanguage(language)) return fail("Choose a language from the list.");

    await updateOwned(COLLECTIONS.snippets, id, owner.uid, { language });
    invalidate(CACHE_TAGS.resources, CACHE_TAGS.snippets, CACHE_TAGS.overview);
    return ok({ language });
  });
}
