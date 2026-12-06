"use client";

import { useRef, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Globe,
  HardDrive,
  Palette,
  Tags,
  TriangleAlert,
  User,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { SETTINGS_TAB_META, settingsTabHref, type SettingsTab } from "@/components/settings/tabs";

const ICONS: Record<SettingsTab, LucideIcon> = {
  profile: User,
  appearance: Palette,
  storage: HardDrive,
  portfolio: Globe,
  categories: Tags,
  danger: TriangleAlert,
};

/**
 * A search-param tablist: one button per section, roving focus, arrow keys move
 * between panels, and `aria-selected` follows the URL instead of local state, so
 * a reload or a pasted link lands on the same section.
 */
export function SettingsTabs({ active }: { active: SettingsTab }) {
  const router = useRouter();
  const refs = useRef(new Map<SettingsTab, HTMLButtonElement>());

  function goTo(tab: SettingsTab) {
    if (tab === active) return;
    router.push(settingsTabHref(tab));
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const count = SETTINGS_TAB_META.length;
    let next: number | null = null;

    if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (index + 1) % count;
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (index - 1 + count) % count;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = count - 1;

    if (next === null) return;
    event.preventDefault();

    const tab = SETTINGS_TAB_META[next]?.id;
    if (!tab) return;
    refs.current.get(tab)?.focus();
    goTo(tab);
  }

  return (
    <div
      role="tablist"
      aria-label="Settings sections"
      className="flex flex-wrap gap-1 border-b border-border pb-px"
    >
      {SETTINGS_TAB_META.map((tab, index) => {
        const Icon = ICONS[tab.id];
        const selected = tab.id === active;

        return (
          <button
            key={tab.id}
            ref={(node) => {
              if (node) refs.current.set(tab.id, node);
              else refs.current.delete(tab.id);
            }}
            type="button"
            role="tab"
            id={`settings-tab-${tab.id}`}
            aria-selected={selected}
            aria-controls={`settings-panel-${tab.id}`}
            tabIndex={selected ? 0 : -1}
            title={tab.blurb}
            onClick={() => goTo(tab.id)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={cn(
              "-mb-px inline-flex items-center gap-2 rounded-sm border px-3 py-2 text-sm transition-colors duration-150",
              selected
                ? "border-border bg-surface text-foreground"
                : "border-transparent text-foreground-muted hover:bg-surface-hover hover:text-foreground",
            )}
          >
            <Icon className={cn("size-4 shrink-0", selected ? "text-accent" : "text-foreground-subtle")} />
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
