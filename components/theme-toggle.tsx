"use client";

import { useEffect } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { type ThemePreference } from "@/lib/theme";
import { applyThemePreference, useStoredTheme } from "@/components/settings/preferences";

const OPTIONS: Array<{ value: ThemePreference; label: string; icon: typeof Sun }> = [
  { value: "light", label: "Light", icon: Sun },
  { value: "system", label: "System", icon: Monitor },
  { value: "dark", label: "Dark", icon: Moon },
];

export function ThemeToggle({ className }: { className?: string }) {
  const preference = useStoredTheme("dark");

  useEffect(() => {
    applyThemePreference(preference);
  }, [preference]);

  function select(next: ThemePreference) {
    applyThemePreference(next);
  }

  return (
    <div
      role="radiogroup"
      aria-label="Colour theme"
      className={[
        "inline-flex items-center gap-0.5 rounded-sm border border-border bg-surface-elevated p-0.5",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {OPTIONS.map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={preference === value}
          title={label}
          onClick={() => select(value)}
          className={[
            "rounded-sm p-1.5 transition-colors duration-150",
            preference === value
              ? "bg-accent text-accent-foreground"
              : "text-foreground-muted hover:text-foreground",
          ].join(" ")}
        >
          <Icon className="size-3.5" />
          <span className="sr-only">{label}</span>
        </button>
      ))}
    </div>
  );
}
