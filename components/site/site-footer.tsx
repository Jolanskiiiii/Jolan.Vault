import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ExternalLink } from "lucide-react";
import { getSiteContent } from "@/lib/data/site";
import { PUBLIC_NAV } from "@/components/site/site-header";

const TAGLINE = "Your world. Under one roof.";

/**
 * Cache Components will not bake a clock into the static shell, so the year is
 * the one part of the footer held back to request time behind this boundary.
 */
async function CurrentYear() {
  await connection();
  return <>{new Date().getFullYear()}</>;
}

/**
 * Social links come from SiteContent only; an unconfigured or failing read
 * leaves the column empty rather than inventing handles.
 */
export async function SiteFooter() {
  const content = await getSiteContent().catch(() => null);
  const socialLinks = (content?.socialLinks ?? []).filter((link) =>
    /^https?:\/\//i.test(link.url),
  );

  return (
    <footer className="mt-24 border-t border-border">
      <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-10 md:flex-row md:items-start md:justify-between">
          <div className="max-w-sm">
            <Link
              href="/"
              className="font-display text-lg tracking-tight text-foreground"
              aria-label="JOLAN.VAULT — home"
            >
              JOLAN<span className="text-accent">.</span>VAULT
            </Link>
            <p className="mt-2 text-sm leading-relaxed text-foreground-muted">{TAGLINE}</p>
          </div>

          <nav aria-label="Footer" className="flex flex-col gap-2">
            <p className="eyebrow">Pages</p>
            {PUBLIC_NAV.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="w-fit text-sm text-foreground-muted underline-offset-4 transition-colors duration-150 hover:text-foreground hover:underline"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          {socialLinks.length > 0 ? (
            <div className="flex flex-col gap-2">
              <p className="eyebrow">Elsewhere</p>
              <ul className="flex flex-col gap-2">
                {socialLinks.map((link) => (
                  <li key={`${link.label}-${link.url}`}>
                    <a
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-sm text-foreground-muted underline-offset-4 transition-colors duration-150 hover:text-foreground hover:underline"
                    >
                      {link.label}
                      <ExternalLink className="size-3 text-foreground-subtle" aria-hidden />
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>

        <div className="mt-12 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-6">
          <p className="text-xs text-foreground-subtle">
            © <Suspense fallback={null}><CurrentYear /></Suspense> JOLAN.VAULT · {TAGLINE}
          </p>
          <Link
            href="/login"
            className="text-xs text-foreground-subtle underline-offset-4 hover:text-foreground hover:underline"
          >
            Sign in
          </Link>
        </div>
      </div>
    </footer>
  );
}
