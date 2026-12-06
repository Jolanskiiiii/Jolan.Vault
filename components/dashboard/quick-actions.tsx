"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  CalendarPlus,
  ChevronDown,
  NotebookText,
  Plus,
  SquareKanban,
  CheckSquare,
} from "lucide-react";
import type { Route } from "next";
import { buttonClasses } from "@/components/ui/button";

const ACTIONS: Array<{ href: Route; label: string; icon: typeof Plus }> = [
  { href: "/dashboard/tasks/new", label: "New task", icon: CheckSquare },
  { href: "/dashboard/notes/new", label: "New note", icon: NotebookText },
  { href: "/dashboard/journal/new", label: "New journal entry", icon: BookOpen },
  { href: "/dashboard/calendar/new", label: "New event", icon: CalendarPlus },
  { href: "/dashboard/projects/new", label: "New project", icon: SquareKanban },
];

export function QuickActions() {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((current) => !current)}
        className={buttonClasses("primary", "md")}
      >
        <Plus className="size-4" />
        Quick add
        <ChevronDown className={`size-3.5 transition-transform duration-150 ${open ? "rotate-180" : ""}`} />
      </button>

      {open ? (
        <div
          role="menu"
          aria-label="Quick add"
          className="absolute right-0 z-40 mt-2 w-60 overflow-hidden rounded-md border border-border bg-surface-elevated shadow-elevated"
        >
          {ACTIONS.map((action) => {
            const Icon = action.icon;
            return (
              <Link
                key={action.href}
                href={action.href}
                role="menuitem"
                onClick={() => setOpen(false)}
                className="flex items-center gap-3 px-4 py-2.5 text-sm text-foreground-muted hover:bg-surface-hover hover:text-foreground"
              >
                <Icon className="size-4 shrink-0 text-foreground-subtle" />
                {action.label}
              </Link>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
