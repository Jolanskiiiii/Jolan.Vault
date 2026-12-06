"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import type { Route } from "next";
import { IconButton } from "@/components/ui/button";

export type PublicNavLink = { href: Route; label: string };

/**
 * One nav definition drives the header on every viewport, so the mobile
 * disclosure can never drift from the desktop row. It is a real disclosure
 * button: aria-expanded, Escape closes it, and following a link collapses it.
 */
export function SiteNav({ links }: { links: PublicNavLink[] }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  function isActive(href: string): boolean {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  const linkClass = (href: string) =>
    [
      "text-sm transition-colors duration-150",
      isActive(href) ? "text-foreground" : "text-foreground-muted hover:text-foreground",
    ].join(" ");

  return (
    <>
      {/* Desktop row */}
      <nav aria-label="Primary" className="hidden items-center gap-7 md:flex">
        {links.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className={linkClass(link.href)}
            aria-current={isActive(link.href) ? "page" : undefined}
          >
            {link.label}
          </Link>
        ))}
      </nav>

      {/* Mobile disclosure */}
      <div className="relative md:hidden">
        <IconButton
          label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          aria-controls="site-nav-mobile"
          onClick={() => setOpen((current) => !current)}
        >
          {open ? <X className="size-4" /> : <Menu className="size-4" />}
        </IconButton>
        {open ? (
          <nav
            id="site-nav-mobile"
            aria-label="Primary"
            className="absolute inset-x-[-1rem] top-full flex flex-col border-b border-border bg-background px-4 py-4 shadow-elevated"
          >
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                className="rounded-sm px-2 py-2.5 text-sm text-foreground-muted transition-colors duration-150 hover:bg-surface-hover hover:text-foreground"
                aria-current={isActive(link.href) ? "page" : undefined}
              >
                {link.label}
              </Link>
            ))}
          </nav>
        ) : null}
      </div>
    </>
  );
}
