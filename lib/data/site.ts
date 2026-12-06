import "server-only";

import { cacheTag } from "next/cache";
import { db } from "@/lib/firebase/admin";
import { CACHE_TAGS } from "@/lib/data/tags";
import { nowIso } from "@/lib/data/firestore";
import { COLLECTIONS, type SiteContent } from "@/types/models";

export const SITE_CONTENT_ID = "main";

/**
 * Deliberately empty rather than illustrative: a portfolio that renders invented
 * skills or achievements would publish falsehoods under the owner's name, so an
 * unconfigured site shows its empty states instead.
 */
export function defaultSiteContent(ownerId: string): SiteContent {
  return {
    id: SITE_CONTENT_ID,
    ownerId,
    headline: "",
    introduction: "",
    biography: [],
    interests: [],
    education: [],
    careerGoals: [],
    achievements: [],
    skills: [],
    socialLinks: [],
    profileImagePath: null,
    updatedAt: "",
  };
}

export async function getSiteContent(ownerId?: string): Promise<SiteContent> {
  "use cache";
  cacheTag(CACHE_TAGS.siteContent);

  const snapshot = await db().collection(COLLECTIONS.siteContent).doc(SITE_CONTENT_ID).get();
  if (!snapshot.exists) return defaultSiteContent(ownerId ?? "");
  return {
    ...defaultSiteContent(ownerId ?? ""),
    ...(snapshot.data() as Omit<SiteContent, "id">),
    id: SITE_CONTENT_ID,
  };
}

export async function saveSiteContent(
  ownerId: string,
  patch: Partial<Omit<SiteContent, "id" | "ownerId" | "updatedAt">>,
): Promise<void> {
  await db()
    .collection(COLLECTIONS.siteContent)
    .doc(SITE_CONTENT_ID)
    .set({ ...patch, ownerId, updatedAt: nowIso() }, { merge: true });
}

/** Drives the "publish" gate: nothing goes public until the basics exist. */
export function isSitePublished(content: SiteContent): boolean {
  return Boolean(content.headline.trim() && content.introduction.trim());
}
