import type { Route } from "next";
import type { ContactStatus } from "@/types/models";

/**
 * Settings is one route with six sections. The active section lives in `?tab=`
 * rather than in client state so a reload, a shared link and the back button all
 * land on the same panel.
 */
export const SETTINGS_TABS = [
  "profile",
  "appearance",
  "storage",
  "portfolio",
  "categories",
  "danger",
] as const;

export type SettingsTab = (typeof SETTINGS_TABS)[number];

export type SettingsTabMeta = {
  id: SettingsTab;
  label: string;
  blurb: string;
};

export const SETTINGS_TAB_META: SettingsTabMeta[] = [
  { id: "profile", label: "Profile", blurb: "The name the workspace shows" },
  { id: "appearance", label: "Appearance", blurb: "Theme and sidebar default" },
  { id: "storage", label: "Storage & backend", blurb: "Workspace budget and Firebase wiring" },
  { id: "portfolio", label: "Portfolio content", blurb: "What the public site says" },
  { id: "categories", label: "Categories", blurb: "Shared labels across the vault" },
  { id: "danger", label: "Danger zone", blurb: "Irreversible workspace changes" },
];

export const MESSAGE_STATUSES: ContactStatus[] = ["New", "Read", "Archived"];

/** `null` means "no filter": the whole inbox, newest first. */
export type InboxStatus = ContactStatus | null;

export function readSettingsTab(value: string | string[] | undefined): SettingsTab {
  return SETTINGS_TABS.includes(value as SettingsTab) ? (value as SettingsTab) : "profile";
}

/**
 * These routes are files this module adds, so the route union generated in
 * `.next/types` does not list them until the next `next dev`/`next build` pass.
 * The assertion keeps `tsc` clean in the meantime and stays valid afterwards.
 */
export function settingsTabHref(tab: SettingsTab): Route {
  return `/dashboard/settings?tab=${tab}` as Route;
}

export function inboxHref(status?: ContactStatus | null, before?: string | null): Route {
  const query = new URLSearchParams();
  if (status) query.set("status", status);
  if (before) query.set("before", before);
  const serialised = query.toString();
  return `/dashboard/settings/messages${serialised ? `?${serialised}` : ""}` as Route;
}
