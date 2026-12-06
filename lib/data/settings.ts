import "server-only";

import { db } from "@/lib/firebase/admin";
import { COLLECTIONS, type WorkspaceSettings } from "@/types/models";
import { nowIso } from "@/lib/data/firestore";

export const DEFAULT_QUOTA_BYTES = 10 * 1024 * 1024 * 1024;

export function defaultSettings(ownerId: string): WorkspaceSettings {
  return {
    id: ownerId,
    ownerId,
    theme: "dark",
    sidebarCollapsed: false,
    storageQuotaBytes: DEFAULT_QUOTA_BYTES,
    updatedAt: "",
  };
}

/**
 * The settings document is keyed by the owner's uid, so there is exactly one per
 * workspace and the first read of a new account simply gets defaults instead of
 * writing a document during a page render.
 */
export async function getWorkspaceSettings(ownerId: string): Promise<WorkspaceSettings> {
  const doc = await db().collection(COLLECTIONS.settings).doc(ownerId).get();
  if (!doc.exists) return defaultSettings(ownerId);
  return { ...defaultSettings(ownerId), ...(doc.data() as Omit<WorkspaceSettings, "id">), id: ownerId };
}

export async function saveWorkspaceSettings(
  ownerId: string,
  patch: Partial<Omit<WorkspaceSettings, "id" | "ownerId" | "updatedAt">>,
): Promise<WorkspaceSettings> {
  const base = defaultSettings(ownerId);
  const payload = {
    ownerId,
    theme: patch.theme ?? base.theme,
    sidebarCollapsed: patch.sidebarCollapsed ?? base.sidebarCollapsed,
    storageQuotaBytes: patch.storageQuotaBytes ?? base.storageQuotaBytes,
    updatedAt: nowIso(),
  };

  await db().collection(COLLECTIONS.settings).doc(ownerId).set(payload, { merge: true });
  return { id: ownerId, ...payload };
}
