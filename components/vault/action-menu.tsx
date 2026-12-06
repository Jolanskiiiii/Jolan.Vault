"use client";

import { useEffect, useId, useRef, useState } from "react";
import { MoreHorizontal, type LucideIcon } from "lucide-react";
import { IconButton } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type ActionMenuItem = {
  label: string;
  icon?: LucideIcon;
  onSelect: () => void;
  tone?: "default" | "danger";
  disabled?: boolean;
};

/**
 * Row actions live behind a menu button rather than seven bare icons. It is
 * built on the platform, not a portal: the trigger is a real button, the items are
 * real buttons in a `role="menu"`, arrow keys move between them, Escape and Tab
 * close, and focus returns to the trigger so nothing is lost on the way out.
 */
export function ActionMenu({
  label,
  items,
  align = "right",
}: {
  label: string;
  items: ActionMenuItem[];
  align?: "left" | "right";
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const options = useRef<Array<HTMLButtonElement | null>>([]);
  const menuId = useId();

  const enabledOrder = () =>
    items.map((item, index) => (item.disabled ? -1 : index)).filter((index) => index >= 0);

  function focusTrigger() {
    root.current?.querySelector<HTMLButtonElement>("[data-jv-menu-trigger]")?.focus();
  }

  function close(restoreFocus = true) {
    setOpen(false);
    if (restoreFocus) focusTrigger();
  }

  useEffect(() => {
    if (!open) return;

    options.current[enabledOrder()[0] ?? 0]?.focus();

    function onPointerDown(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) close(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
      }
    }

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, items]);

  function moveFocus(from: number, direction: 1 | -1) {
    const order = enabledOrder();
    if (order.length === 0) return;
    const position = order.indexOf(from);
    const target =
      position === -1
        ? order[0]
        : order[(position + direction + order.length) % order.length];
    options.current[target]?.focus();
  }

  return (
    <div ref={root} className="relative">
      <IconButton
        data-jv-menu-trigger
        label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => {
          if (open) {
            close();
            return;
          }
          options.current = [];
          setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" && !open) {
            event.preventDefault();
            options.current = [];
            setOpen(true);
          }
        }}
      >
        <MoreHorizontal className="size-4" />
      </IconButton>

      {open ? (
        <div
          id={menuId}
          role="menu"
          aria-label={label}
          tabIndex={-1}
          className={cn(
            "absolute top-full z-30 mt-1 w-60 overflow-hidden rounded-md border border-border bg-surface-elevated py-1 shadow-elevated",
            align === "right" ? "right-0" : "left-0",
          )}
        >
          {items.map((item, index) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                ref={(node) => {
                  options.current[index] = node;
                }}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={() => {
                  close(false);
                  item.onSelect();
                }}
                onKeyDown={(event) => {
                  if (event.key === "ArrowDown") {
                    event.preventDefault();
                    moveFocus(index, 1);
                  } else if (event.key === "ArrowUp") {
                    event.preventDefault();
                    if (index === 0) focusTrigger();
                    else moveFocus(index, -1);
                  } else if (event.key === "Home") {
                    event.preventDefault();
                    moveFocus(-1, 1);
                  } else if (event.key === "End") {
                    event.preventDefault();
                    const order = enabledOrder();
                    options.current[order.at(-1) ?? 0]?.focus();
                  } else if (event.key === "Tab") {
                    close(false);
                  }
                }}
                className={cn(
                  "flex w-full items-center gap-3 px-4 py-2 text-left text-sm transition-colors duration-150 disabled:opacity-45",
                  item.tone === "danger"
                    ? "text-danger hover:bg-danger/12"
                    : "text-foreground-muted hover:bg-surface-hover hover:text-foreground",
                )}
              >
                {Icon ? <Icon className="size-4 shrink-0" /> : null}
                {item.label}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
