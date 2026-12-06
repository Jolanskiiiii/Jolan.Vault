import "server-only";

import { updateTag } from "next/cache";

export const CACHE_TAGS = {
  vault: "jv-vault",
  projects: "jv-projects",
  tasks: "jv-tasks",
  notes: "jv-notes",
  journal: "jv-journal",
  resources: "jv-resources",
  snippets: "jv-snippets",
  events: "jv-events",
  categories: "jv-categories",
  settings: "jv-settings",
  overview: "jv-overview",
  messages: "jv-messages",
  siteContent: "jv-site-content",
  portfolio: "jv-portfolio",
} as const;

export type CacheTag = (typeof CACHE_TAGS)[keyof typeof CACHE_TAGS];

/**
 * `updateTag` is the read-your-own-writes path from inside a Server Action or
 * route handler. It cannot run during a render, so mutations call this after
 * their write and before any redirect.
 */
export function invalidate(...tags: CacheTag[]): void {
  for (const tag of tags) updateTag(tag);
}
