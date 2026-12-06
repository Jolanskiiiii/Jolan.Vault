import { Suspense } from "react";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";

/**
 * Public chrome for every visitor-facing route. Nothing here reads cookies,
 * headers or the dashboard: the header is static markup, and the footer's one
 * cached read (SiteContent social links) sits behind Suspense with a silent
 * fallback, so the whole shell stays prerenderable.
 */
export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-50 focus:rounded-sm focus:border focus:border-border focus:bg-surface focus:px-4 focus:py-2 focus:text-sm focus:text-foreground"
      >
        Skip to content
      </a>
      <SiteHeader />
      <main id="main" tabIndex={-1} className="focus:outline-none">
        {children}
      </main>
      <Suspense fallback={<div className="mt-24 h-px w-full bg-border" />}>
        <SiteFooter />
      </Suspense>
    </>
  );
}
