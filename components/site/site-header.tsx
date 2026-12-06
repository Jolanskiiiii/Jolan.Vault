import Link from "next/link";
import type { Route } from "next";
import { ThemeToggle } from "@/components/theme-toggle";
import { SiteNav, type PublicNavLink } from "@/components/site/site-nav";

export const PUBLIC_NAV: PublicNavLink[] = [
  { href: "/" as Route, label: "Home" },
  { href: "/projects" as Route, label: "Projects" },
  { href: "/skills" as Route, label: "Skills" },
  { href: "/achievements" as Route, label: "Achievements" },
  { href: "/about" as Route, label: "About" },
  { href: "/contact" as Route, label: "Contact" },
];

/**
 * Sticky so it is always reachable, but solid: no translucency, and the
 * reserved height means reading a page never shifts it.
 */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="shrink-0 font-display text-xl tracking-tight text-foreground"
          aria-label="JOLAN.VAULT — home"
        >
          JOLAN<span className="text-accent">.</span>VAULT
        </Link>

        <div className="flex items-center gap-4 md:gap-6">
          <SiteNav links={PUBLIC_NAV} />
          <ThemeToggle className="hidden sm:inline-flex" />
          <Link
            href="/login"
            className="hidden text-xs tracking-wide text-foreground-subtle underline-offset-4 transition-colors duration-150 hover:text-foreground hover:underline sm:inline"
          >
            Sign in
          </Link>
          {/* Small viewports keep access to the theme and the sign-in door via
              the panel-free tail of the bar rather than crowding the nav. */}
          <span className="inline-flex items-center gap-3 sm:hidden">
            <ThemeToggle />
            <Link
              href="/login"
              className="text-xs text-foreground-subtle underline-offset-4 hover:text-foreground hover:underline"
            >
              Sign in
            </Link>
          </span>
        </div>
      </div>
    </header>
  );
}
