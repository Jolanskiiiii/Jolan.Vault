import { useSyncExternalStore } from "react";
import {
  resolveTheme,
  THEME_STORAGE_KEY,
  type ResolvedTheme,
  type ThemePreference,
} from "@/lib/theme";

/**
 * Shared with the sidebar in `components/dashboard/shell.tsx`: reading and
 * writing the same string is what lets a saved workspace preference reach the
 * browser that is already rendering the sidebar.
 */
export const SIDEBAR_STORAGE_KEY = "jv-sidebar-collapsed";

function systemTheme(): ResolvedTheme {
  if (typeof window === "undefined") return "dark";
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

/**
 * Mirrors `public/theme.js` exactly: the pre-paint script trusts `localStorage`,
 * so saving the server-side preference without writing the browser copy would
 * snap the next load back to the old theme.
 */
export function applyThemePreference(preference: ThemePreference): ResolvedTheme {
  if (typeof window === "undefined") return "dark";

  try {
    localStorage.setItem(THEME_STORAGE_KEY, preference);
  } catch {
    // A blocked storage area must not stop the preference from being saved.
  }

  const resolved = resolveTheme(preference, systemTheme());
  document.documentElement.dataset.theme = resolved;
  window.dispatchEvent(new CustomEvent("jv:theme-change", { detail: preference }));
  return resolved;
}

/** `null` means this browser has never chosen, so the workspace record applies. */
export function readStoredTheme(): ThemePreference | null {
  if (typeof window === "undefined") return null;
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    return stored === "light" || stored === "dark" || stored === "system" ? stored : null;
  } catch {
    return null;
  }
}

export function applySidebarPreference(collapsed: boolean): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(SIDEBAR_STORAGE_KEY, collapsed ? "1" : "0");
  } catch {
    // Ignored for the same reason as the theme write.
  }
  window.dispatchEvent(new CustomEvent("jv:sidebar-change", { detail: collapsed }));
}

/** `null` when the owner has never touched the sidebar control in this browser. */
export function readStoredSidebar(): boolean | null {
  if (typeof window === "undefined") return null;
  try {
    const stored = localStorage.getItem(SIDEBAR_STORAGE_KEY);
    return stored === null ? null : stored === "1";
  } catch {
    return null;
  }
}

const THEME_EVENT = "jv:theme-change";
const SIDEBAR_EVENT = "jv:sidebar-change";

/**
 * The browser is the source of truth for these two preferences, so they are read
 * as an external store rather than copied into component state by an effect. The
 * `storage` event covers other tabs; a `matchMedia` change covers a system-theme
 * switch while the preference is set to `system`.
 */
function watch(event: string, onChange: () => void): () => void {
  const listener = () => onChange();
  const media = window.matchMedia("(prefers-color-scheme: light)");
  window.addEventListener(event, listener);
  window.addEventListener("storage", listener);
  media.addEventListener("change", listener);
  return () => {
    window.removeEventListener(event, listener);
    window.removeEventListener("storage", listener);
    media.removeEventListener("change", listener);
  };
}

const watchTheme = (onChange: () => void) => watch(THEME_EVENT, onChange);
const watchSidebar = (onChange: () => void) => watch(SIDEBAR_EVENT, onChange);

export function useStoredTheme(fallback: ThemePreference): ThemePreference {
  return useSyncExternalStore(
    watchTheme,
    () => readStoredTheme() ?? fallback,
    () => fallback,
  );
}

export function useStoredSidebar(fallback: boolean): boolean {
  return useSyncExternalStore(
    watchSidebar,
    () => readStoredSidebar() ?? fallback,
    () => fallback,
  );
}
