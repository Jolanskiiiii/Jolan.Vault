"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ExternalLink, LogOut, Menu, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { DASHBOARD_NAV, isActivePath } from "@/lib/navigation";
import { signOutAction } from "@/lib/auth/actions";
import { ThemeToggle } from "@/components/theme-toggle";
import { IconButton } from "@/components/ui/button";
import { applySidebarPreference, useStoredSidebar } from "@/components/settings/preferences";

export function DashboardShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const collapsed = useStoredSidebar(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerPath, setDrawerPath] = useState(pathname);

  // Navigating away closes the mobile drawer. Comparing against the path that
  // opened it keeps the reset in render instead of a follow-up effect.
  if (drawerPath !== pathname) {
    setDrawerPath(pathname);
    setDrawerOpen(false);
  }

  useEffect(() => {
    document.body.style.overflow = drawerOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [drawerOpen]);

  function toggleCollapsed() {
    applySidebarPreference(!collapsed);
  }

  const nav = (
    <nav aria-label="Workspace" className="flex flex-1 flex-col gap-1 overflow-y-auto p-3">
      {DASHBOARD_NAV.map((item) => {
        const active = isActivePath(pathname, item.href);
        const Icon = item.icon;

        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            title={collapsed ? item.label : undefined}
            className={[
              "group flex items-center gap-3 rounded-sm px-3 py-2 text-sm transition-colors duration-150",
              active
                ? "bg-surface-elevated text-foreground"
                : "text-foreground-muted hover:bg-surface-hover hover:text-foreground",
              collapsed ? "justify-center px-2" : "",
            ].join(" ")}
          >
            <Icon
              className={`size-4 shrink-0 ${active ? "text-accent" : "text-foreground-subtle"}`}
            />
            {!collapsed && <span className="truncate">{item.label}</span>}
          </Link>
        );
      })}
    </nav>
  );

  const brand = (
    <Link
      href="/dashboard"
      className={[
        "flex items-center gap-2 border-b border-border px-4 py-5",
        collapsed ? "justify-center px-2" : "",
      ].join(" ")}
    >
      <span
        className={[
          "truncate font-display text-lg tracking-tight text-foreground",
          collapsed ? "hidden" : "",
        ].join(" ")}
      >
        JOLAN.VAULT
      </span>
    </Link>
  );

  const footer = (
    <div className="flex flex-col gap-1 border-t border-border p-3">
      <Link
        href="/"
        target="_blank"
        className={[
          "flex items-center gap-3 rounded-sm px-3 py-2 text-sm text-foreground-muted hover:bg-surface-hover hover:text-foreground",
          collapsed ? "justify-center px-2" : "",
        ].join(" ")}
      >
        <ExternalLink className="size-4 shrink-0" />
        {!collapsed && <span>Public site</span>}
      </Link>

      <form action={signOutAction}>
        <button
          type="submit"
          className={[
            "flex w-full items-center gap-3 rounded-sm px-3 py-2 text-sm text-foreground-muted hover:bg-surface-hover hover:text-danger",
            collapsed ? "justify-center px-2" : "",
          ].join(" ")}
        >
          <LogOut className="size-4 shrink-0" />
          {!collapsed && <span>Sign out</span>}
        </button>
      </form>
    </div>
  );

  return (
    <div className="flex min-h-svh">
      <a
        href="#dashboard-main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-sm focus:bg-accent focus:px-3 focus:py-2 focus:text-accent-foreground"
      >
        Skip to content
      </a>

      <aside
        className={[
          "sticky top-0 hidden h-svh shrink-0 flex-col border-r border-border bg-surface transition-[width] duration-200 lg:flex",
          collapsed ? "w-[68px]" : "w-[248px]",
        ].join(" ")}
      >
        {brand}
        {nav}
        <div className="flex items-center gap-1 border-t border-border p-3">
          <IconButton
            label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={toggleCollapsed}
          >
            {collapsed ? (
              <PanelLeftOpen className="size-4" />
            ) : (
              <PanelLeftClose className="size-4" />
            )}
          </IconButton>
          {!collapsed && <ThemeToggle className="ml-auto" />}
        </div>
        {footer}
      </aside>

      {drawerOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setDrawerOpen(false)}
            className="absolute inset-0 bg-midnight-950/70"
          />
          <div className="relative flex h-full w-[268px] max-w-[82vw] flex-col border-r border-border bg-surface">
            <div className="flex items-center justify-between border-b border-border px-4 py-4">
              <span className="font-display text-lg text-foreground">JOLAN.VAULT</span>
              <IconButton label="Close navigation" onClick={() => setDrawerOpen(false)}>
                <X className="size-4" />
              </IconButton>
            </div>
            {nav}
            {footer}
          </div>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-border bg-background/85 px-4 py-3 backdrop-blur lg:hidden">
          <IconButton label="Open navigation" onClick={() => setDrawerOpen(true)}>
            <Menu className="size-4" />
          </IconButton>
          <span className="truncate text-sm text-foreground-muted">
            {DASHBOARD_NAV.find((item) => isActivePath(pathname, item.href))?.label ?? "Workspace"}
          </span>
          <ThemeToggle className="ml-auto" />
        </header>

        <main id="dashboard-main" className="flex-1">
          {children}
        </main>
      </div>
    </div>
  );
}
