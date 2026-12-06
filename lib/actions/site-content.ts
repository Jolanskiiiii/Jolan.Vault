"use server";

import { fail, guard, list, nullableStr, ok, raw, str } from "@/lib/actions/kit";
import type { ActionResult, FieldErrors } from "@/lib/actions/kit";
import { requireOwnerApi } from "@/lib/auth/dal";
import { defaultSiteContent, saveSiteContent } from "@/lib/data/site";
import { CACHE_TAGS, invalidate } from "@/lib/data/tags";
import { siteContentInputSchema } from "@/lib/validation/entities";
import type { SiteContent } from "@/types/models";

/**
 * The portfolio editor posts one FormData body. Array rows arrive indexed
 * (`skills.2.name`) because `components/settings/form-utils.ts` flattens them
 * that way, and a row whose fields are all blank is dropped before validation
 * rather than stored as an empty achievement.
 */
function rows(formData: FormData, prefix: string, fields: string[]): Array<Record<string, string>> {
  const byIndex = new Map<string, Record<string, string>>();

  for (const [key, value] of formData.entries()) {
    if (typeof value !== "string") continue;
    if (!key.startsWith(`${prefix}.`)) continue;

    const [, index, field] = key.split(".");
    if (!index || !field || !fields.includes(field)) continue;

    const row = byIndex.get(index) ?? {};
    row[field] = value;
    byIndex.set(index, row);
  }

  return [...byIndex.entries()]
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([, row]) => row)
    .filter((row) => Object.values(row).some((entry) => String(entry ?? "").trim().length > 0));
}

/**
 * Zod 4 types an issue path as `PropertyKey[]`, which is wider than the path
 * `kit.zodIssues` accepts, so this schema's errors are flattened here first. The
 * grouping below is the same rule the shared helper uses — path joined with dots,
 * blank path becomes "form" — so the client sees identical field keys.
 */
function issueList(error: { issues: ReadonlyArray<{ path: ReadonlyArray<PropertyKey>; message: string }> }) {
  return error.issues.map((issue) => ({
    path: issue.path.map((part) => String(part)),
    message: issue.message,
  }));
}

function fieldErrorsFrom(issues: ReturnType<typeof issueList>): FieldErrors {
  const fieldErrors: FieldErrors = {};
  for (const issue of issues) {
    const key = issue.path.join(".") || "form";
    (fieldErrors[key] ??= []).push(issue.message);
  }
  return fieldErrors;
}

function firstIssue(issues: ReturnType<typeof issueList>) {
  const first = issues[0];
  if (!first) return "Some fields need attention.";
  const path = first.path.join(".") || "form";
  return `${path}: ${first.message}`;
}

export async function saveSiteContentAction(formData: FormData): Promise<ActionResult> {
  return guard(async () => {
    const owner = await requireOwnerApi();

    const candidate = {
      headline: str(formData, "headline"),
      introduction: raw(formData, "introduction"),
      biography: list(formData, "biography"),
      interests: list(formData, "interests"),
      careerGoals: list(formData, "careerGoals"),
      achievements: rows(formData, "achievements", ["title", "detail", "period", "link"]),
      education: rows(formData, "education", ["institution", "credential", "period", "detail"]),
      skills: rows(formData, "skills", ["name", "group", "level"]),
      socialLinks: rows(formData, "socialLinks", ["label", "url"]),
      profileImagePath: nullableStr(formData, "profileImagePath"),
    };

    const parsed = siteContentInputSchema.safeParse(candidate);
    if (!parsed.success) {
      const issues = issueList(parsed.error);
      return fail(firstIssue(issues), fieldErrorsFrom(issues));
    }

    const content = parsed.data;
    const patch: Partial<Omit<SiteContent, "id" | "ownerId" | "updatedAt">> = {
      headline: content.headline,
      introduction: content.introduction,
      biography: content.biography,
      interests: content.interests,
      careerGoals: content.careerGoals,
      achievements: content.achievements.map((entry) => ({
        title: entry.title,
        detail: entry.detail,
        period: entry.period,
        link: entry.link ?? null,
      })),
      education: content.education.map((entry) => ({
        institution: entry.institution,
        credential: entry.credential,
        period: entry.period,
        detail: entry.detail,
      })),
      skills: content.skills.map((entry) => ({
        name: entry.name,
        group: entry.group,
        level: entry.level,
      })),
      socialLinks: content.socialLinks.map((entry) => ({ label: entry.label, url: entry.url })),
      profileImagePath: content.profileImagePath ?? null,
    };

    await saveSiteContent(owner.uid, patch);
    invalidate(CACHE_TAGS.siteContent, CACHE_TAGS.portfolio, CACHE_TAGS.overview);
    return ok();
  });
}

/** Every writable `siteContent` field except the ids `saveSiteContent` stamps. */
type ContentPatch = Partial<Omit<SiteContent, "id" | "ownerId" | "updatedAt">>;

/**
 * Danger zone. `saveSiteContentAction` cannot produce this payload because
 * `siteContentInputSchema` requires a headline and an introduction, and an empty
 * public site is exactly the point here. The fields are taken from
 * `defaultSiteContent` so the blank state stays defined in one place.
 */
export async function clearSiteContentAction(): Promise<ActionResult> {
  return guard(async () => {
    const owner = await requireOwnerApi();
    const empty = defaultSiteContent(owner.uid);
    const blank: ContentPatch = {
      headline: empty.headline,
      introduction: empty.introduction,
      biography: empty.biography,
      interests: empty.interests,
      careerGoals: empty.careerGoals,
      achievements: empty.achievements,
      education: empty.education,
      skills: empty.skills,
      socialLinks: empty.socialLinks,
      profileImagePath: empty.profileImagePath,
    };

    await saveSiteContent(owner.uid, blank);
    invalidate(CACHE_TAGS.siteContent, CACHE_TAGS.portfolio, CACHE_TAGS.overview);
    return ok();
  });
}
