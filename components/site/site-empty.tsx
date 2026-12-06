import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/status";
import { PUBLIC_NAV } from "@/components/site/site-header";

/**
 * The honest nothing-here-yet panel. Every public empty state points onward
 * into the site rather than stranding the visitor.
 */
export function SiteEmpty({
  title,
  description,
  backHref = "/",
  backLabel = "Back to home",
}: {
  title: string;
  description: string;
  backHref?: string;
  backLabel?: string;
}) {
  return (
    <EmptyState
      title={title}
      description={description}
      action={
        <Link href={backHref as never} className={buttonClasses("secondary", "sm")}>
          {backLabel}
        </Link>
      }
    />
  );
}

/** A quiet link row used under empty states and on the not-found page. */
export function SiteNavLinkRow({ exclude }: { exclude?: string }) {
  const links = PUBLIC_NAV.filter((link) => link.href !== exclude);
  return (
    <nav aria-label="Site pages" className="flex flex-wrap items-center gap-x-6 gap-y-2">
      {links.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          className="text-sm text-foreground-muted underline-offset-4 transition-colors duration-150 hover:text-foreground hover:underline"
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}
