import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/surface";
import { PUBLIC_NAV } from "@/components/site/site-header";

/**
 * Rendered for unknown public routes and notFound() calls inside the group.
 * It offers the whole nav so a wrong URL is a doorway, not a dead end.
 */
export default function PublicNotFound() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-24 sm:px-6 md:py-32 lg:px-8">
      <PageHeader
        title="This room doesn't exist yet"
        description="The page you asked for is not published here. It may have been renamed, unpublished — or never written."
      />

      <nav aria-label="Site pages" className="mt-12">
        <ul className="flex flex-wrap gap-2">
          {PUBLIC_NAV.filter((link) => link.href !== "/").map((link) => (
            <li key={link.href}>
              <Link
                href={link.href}
                className="inline-flex items-center rounded-sm border border-border bg-surface px-4 py-2 text-sm text-foreground-muted transition-colors duration-150 hover:border-border-strong hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <div className="mt-10 flex flex-wrap gap-3">
        <Link href="/" className={buttonClasses("primary", "md")}>
          Back to home
        </Link>
        <Link href="/contact" className={buttonClasses("ghost", "md")}>
          Report a broken link
        </Link>
      </div>
    </div>
  );
}
