"use server";

import { guard, num, ok, fail, str, nullableStr, zodIssues } from "@/lib/actions/kit";
import type { ActionResult } from "@/lib/actions/kit";
import { requireOwnerApi } from "@/lib/auth/dal";
import { updateProfile } from "@/lib/data/profile";
import { saveWorkspaceSettings } from "@/lib/data/settings";
import { CACHE_TAGS, invalidate } from "@/lib/data/tags";
import { settingsInputSchema } from "@/lib/validation/entities";
import { profileInputSchema } from "@/components/settings/schemas";
import type { ThemePreference } from "@/lib/theme";

/**
 * Every action re-reads the session rather than trusting the caller: a Server
 * Action is a public POST endpoint, so ownership is resolved from the cookie and
 * the Firestore document id, never from the form body.
 */

export async function saveTheme(theme: ThemePreference): Promise<ActionResult> {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const parsed = settingsInputSchema.shape.theme.safeParse(theme);
    if (!parsed.success) {
      return fail("Choose Dark, Light or System.", zodIssues(parsed.error));
    }

    await saveWorkspaceSettings(owner.uid, { theme: parsed.data });
    invalidate(CACHE_TAGS.settings, CACHE_TAGS.overview);
    return ok();
  });
}

/**
 * The workspace record of the same choice `components/theme-toggle.tsx` writes to
 * `localStorage`. The browser stays authoritative for the pre-paint script; this
 * is what another device reads on first paint.
 */
export async function saveSidebarPreference(collapsed: boolean): Promise<ActionResult> {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const parsed = settingsInputSchema.shape.sidebarCollapsed.safeParse(collapsed);
    if (!parsed.success) {
      return fail("That sidebar setting is not a yes or no value.", zodIssues(parsed.error));
    }

    await saveWorkspaceSettings(owner.uid, { sidebarCollapsed: parsed.data });
    invalidate(CACHE_TAGS.settings);
    return ok();
  });
}

export async function saveQuota(formData: FormData): Promise<ActionResult> {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const parsed = settingsInputSchema.shape.storageQuotaBytes.safeParse(
      num(formData, "storageQuotaBytes"),
    );
    if (!parsed.success) {
      return fail(
        "Enter a quota between 1 MB and 1 TB in bytes.",
        zodIssues(parsed.error),
      );
    }

    await saveWorkspaceSettings(owner.uid, { storageQuotaBytes: parsed.data });
    invalidate(CACHE_TAGS.settings, CACHE_TAGS.overview);
    return ok();
  });
}

export async function saveProfile(formData: FormData): Promise<ActionResult> {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const parsed = profileInputSchema.safeParse({
      displayName: str(formData, "displayName"),
      photoURL: nullableStr(formData, "photoURL"),
    });
    if (!parsed.success) {
      return fail("Some fields need attention.", zodIssues(parsed.error));
    }

    await updateProfile(owner.uid, {
      displayName: parsed.data.displayName,
      // Uploaded avatars are out of scope; the field stores an external URL only.
      photoURL: parsed.data.photoURL ?? null,
    });
    invalidate(CACHE_TAGS.settings, CACHE_TAGS.overview);
    return ok();
  });
}
