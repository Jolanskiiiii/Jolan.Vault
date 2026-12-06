"use client";

import Link from "next/link";
import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import { ErrorState } from "@/components/ui/status";
import { buttonClasses } from "@/components/ui/button";

/**
 * Group-level boundary for the public routes. The error is logged client-side;
 * production Next only forwards a generic message with a digest, so the panel
 * stays honest about what a visitor can actually see.
 */
export default function PublicError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error("[public-route-error]", error);
  }, [error]);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-24 sm:px-6 lg:px-8">
      <div className="max-w-xl">
        <div className="flex items-center gap-3">
          <AlertTriangle className="size-5 text-warning" aria-hidden />
          <p className="eyebrow">JOLAN.VAULT</p>
        </div>
        <h1 className="mt-4 text-3xl text-foreground md:text-4xl">
          This part of the house hit a snag.
        </h1>
        <div className="mt-6">
          <ErrorState
            title="The page could not be rendered"
            message="Something went wrong while building this page. It is usually temporary — try again, or move along to another room."
          />
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <button type="button" onClick={retry} className={buttonClasses("primary", "md")}>
            Try again
          </button>
          <Link href="/" className={buttonClasses("secondary", "md")}>
            Back to home
          </Link>
        </div>
      </div>
    </div>
  );
}
