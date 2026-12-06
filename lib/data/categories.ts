import "server-only";

import { listOwned } from "@/lib/data/firestore";
import { COLLECTIONS, type Category, type CategoryKind } from "@/types/models";

/**
 * Categories are shared by every module, so the read lives here rather than in
 * each feature's data file. The list is small and ordered, so it is fetched in
 * full instead of paginated.
 */
export async function listCategories(ownerId: string, kind?: CategoryKind): Promise<Category[]> {
  const { rows } = await listOwned<Category>(COLLECTIONS.categories, ownerId, {
    orderBy: "sortOrder",
    limit: 200,
    where: kind ? [["kind", "==", kind]] : [],
  });
  return rows;
}

export async function categoryNameMap(ownerId: string): Promise<Record<string, string>> {
  const rows = await listCategories(ownerId);
  return Object.fromEntries(rows.map((row) => [row.id, row.name]));
}
