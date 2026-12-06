"use server";

import { guard, nullableStr, ok, fail, str, zodIssues } from "@/lib/actions/kit";
import type { ActionResult } from "@/lib/actions/kit";
import { requireOwnerApi } from "@/lib/auth/dal";
import { createOwned, deleteOwned, getOwned, updateOwned } from "@/lib/data/firestore";
import { listCategories } from "@/lib/data/categories";
import { CACHE_TAGS, invalidate } from "@/lib/data/tags";
import { db } from "@/lib/firebase/admin";
import { categoryInputSchema } from "@/lib/validation/entities";
import { COLLECTIONS, type Category, type CollectionName } from "@/types/models";

/**
 * Categories are read-only neighbours for every other module, so deleting one is
 * refused rather than cascaded: a silent detach would quietly unlabel notes,
 * resources and events that the owner filed there on purpose.
 */
const CATEGORY_LINKS: Array<{ collection: CollectionName; field: string; noun: string }> = [
  { collection: COLLECTIONS.notes, field: "categoryId", noun: "note" },
  { collection: COLLECTIONS.resources, field: "categoryId", noun: "resource" },
  { collection: COLLECTIONS.snippets, field: "categoryId", noun: "snippet" },
  { collection: COLLECTIONS.events, field: "categoryId", noun: "event" },
  // `FileRecord` carries `folderId`, not `categoryId`, today. The probe is kept
  // so a file category is still refused if the vault ever starts storing one.
  { collection: COLLECTIONS.files, field: "categoryId", noun: "file" },
  // Projects store the category *name* (`Project.category`), not its id.
  { collection: COLLECTIONS.projects, field: "category", noun: "project" },
];

async function countReferences(
  ownerId: string,
  category: Category,
): Promise<Array<{ noun: string; count: number }>> {
  const results = await Promise.all(
    CATEGORY_LINKS.map(async ({ collection, field, noun }) => {
      const value = field === "category" ? category.name : category.id;
      const snapshot = await db()
        .collection(collection)
        .where("ownerId", "==", ownerId)
        .where(field, "==", value)
        .count()
        .get();
      return { noun, count: snapshot.data().count };
    }),
  );

  return results.filter((entry) => entry.count > 0);
}

function describeReferences(references: Array<{ noun: string; count: number }>): string {
  return references
    .map((entry) => `${entry.count} ${entry.noun}${entry.count === 1 ? "" : "s"}`)
    .join(", ");
}

/**
 * Options for the shared picker on a page that did not render the list itself.
 * The `ownerId` argument keeps the call sites uniform across modules; the
 * identity used for the read always comes from the session, never from the client.
 */
export async function loadCategories(
  ownerId: string,
  kind?: Category["kind"],
): Promise<ActionResult<Category[]>> {
  return guard(async () => {
    const owner = await requireOwnerApi();
    void ownerId;
    return ok(await listCategories(owner.uid, kind));
  });
}

export async function createCategory(formData: FormData): Promise<ActionResult> {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const kind = str(formData, "kind");
    const existing = await listCategories(owner.uid, kind as Category["kind"]);
    const sortOrder = str(formData, "sortOrder") || String((existing.at(-1)?.sortOrder ?? 0) + 10);

    const parsed = categoryInputSchema.safeParse({
      kind,
      name: str(formData, "name"),
      color: nullableStr(formData, "color") ?? undefined,
      sortOrder,
    });
    if (!parsed.success) {
      return fail("Some fields need attention.", zodIssues(parsed.error));
    }

    const clash = existing.some(
      (category) => category.name.toLowerCase() === parsed.data.name.toLowerCase(),
    );
    if (clash) {
      return fail(
        `A ${parsed.data.kind} category called "${parsed.data.name}" already exists.`,
        { name: ["That name is already used in this group."] },
      );
    }

    await createOwned(COLLECTIONS.categories, owner.uid, {
      kind: parsed.data.kind,
      name: parsed.data.name,
      color: parsed.data.color ?? null,
      sortOrder: parsed.data.sortOrder,
    });

    invalidate(CACHE_TAGS.categories, CACHE_TAGS.settings, CACHE_TAGS.overview);
    return ok();
  });
}

export async function renameCategory(formData: FormData): Promise<ActionResult> {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const id = str(formData, "id");
    if (!id) return fail("That category is missing from the form.");

    const category = await getOwned<Category>(COLLECTIONS.categories, id, owner.uid);
    if (!category) return fail("That category no longer exists.");

    const name = categoryInputSchema.shape.name.safeParse(str(formData, "name"));
    if (!name.success) return fail("Name needs attention.", zodIssues(name.error));

    const color = categoryInputSchema.shape.color.safeParse(nullableStr(formData, "color"));
    if (!color.success) return fail("Colour needs attention.", zodIssues(color.error));

    const siblings = await listCategories(owner.uid, category.kind);
    const clash = siblings.some(
      (other) =>
        other.id !== id && other.name.toLowerCase() === name.data.toLowerCase(),
    );
    if (clash) {
      return fail(`Another ${category.kind} category is already called "${name.data}".`, {
        name: ["That name is already used in this group."],
      });
    }

    await updateOwned(COLLECTIONS.categories, id, owner.uid, {
      name: name.data,
      color: color.data ?? null,
    });

    // Projects match a category by name, so a rename moves with them.
    invalidate(CACHE_TAGS.categories, CACHE_TAGS.settings, CACHE_TAGS.projects, CACHE_TAGS.overview);
    return ok();
  });
}

/**
 * Refuses while anything still points at the category and says by how much, so
 * the owner can retag first. Nothing is detached as a side effect.
 */
export async function deleteCategory(id: string): Promise<ActionResult> {
  return guard(async () => {
    const owner = await requireOwnerApi();
    if (!id.trim()) return fail("Pick a category to delete.");

    const categories = await listCategories(owner.uid);
    const category = categories.find((entry) => entry.id === id);
    if (!category) return fail("That category no longer exists.");

    const references = await countReferences(owner.uid, category);
    const total = references.reduce((sum, entry) => sum + entry.count, 0);
    if (total > 0) {
      return fail(
        `"${category.name}" is still used by ${describeReferences(references)}. ` +
          "Retag or delete those items first — nothing was removed.",
      );
    }

    await deleteOwned(COLLECTIONS.categories, id, owner.uid);
    invalidate(CACHE_TAGS.categories, CACHE_TAGS.settings, CACHE_TAGS.overview);
    return ok();
  });
}

/** Swaps `sortOrder` with the neighbour in the same kind: no drag-and-drop theatre. */
export async function reorderCategory(formData: FormData): Promise<ActionResult> {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const id = str(formData, "id");
    const direction = str(formData, "direction");
    if (!id || (direction !== "up" && direction !== "down")) {
      return fail("That reorder request was malformed.");
    }

    const all = await listCategories(owner.uid);
    const category = all.find((entry) => entry.id === id);
    if (!category) return fail("That category no longer exists.");

    const group = all.filter((entry) => entry.kind === category.kind);
    const index = group.findIndex((entry) => entry.id === id);
    const neighbour = direction === "up" ? group[index - 1] : group[index + 1];
    if (!neighbour) {
      return fail(`"${category.name}" is already ${direction === "up" ? "first" : "last"} in ${category.kind}.`);
    }

    await updateOwned(COLLECTIONS.categories, category.id, owner.uid, {
      sortOrder: neighbour.sortOrder,
    });
    await updateOwned(COLLECTIONS.categories, neighbour.id, owner.uid, {
      sortOrder: category.sortOrder,
    });

    invalidate(CACHE_TAGS.categories, CACHE_TAGS.settings, CACHE_TAGS.overview);
    return ok();
  });
}
