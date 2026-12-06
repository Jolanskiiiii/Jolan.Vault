import { Suspense } from "react";
import { ExternalLink } from "lucide-react";
import { getSiteContent } from "@/lib/data/site";
import { isExternalUrl } from "@/lib/utils";
import { PageHeader } from "@/components/ui/surface";
import { ErrorState, SkeletonRows } from "@/components/ui/status";
import { SiteEmpty } from "@/components/site/site-empty";

export const metadata = {
  title: "Achievements",
  description: "Recognitions and milestones, listed in the owner's own words.",
};

export default function AchievementsPage() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 md:py-20 lg:px-8">
      <PageHeader
        title="Achievements"
        description="Milestones worth writing down, exactly as they were entered — no counters, no rounding up."
      />
      <div className="mt-12 max-w-3xl">
        <Suspense fallback={<SkeletonRows rows={3} />}>
          <AchievementsBody />
        </Suspense>
      </div>
    </div>
  );
}

async function AchievementsBody() {
  const content = await getSiteContent().catch(() => null);

  if (!content) {
    return (
      <ErrorState
        title="Content unavailable"
        message="The achievements list could not be loaded right now. Please refresh."
      />
    );
  }

  if (content.achievements.length === 0) {
    return (
      <SiteEmpty
        title="Nothing announced yet"
        description="Achievements appear here when the owner adds them to the site content. An empty list stays an empty list."
        backHref="/projects"
        backLabel="See the work instead"
      />
    );
  }

  return (
    <ol className="flex flex-col divide-y divide-border border-y border-border">
      {content.achievements.map((achievement, index) => {
        const linkHref = achievement.link ?? "";
        return (
          <li key={`${achievement.title}-${index}`} className="flex flex-col gap-2 py-7 sm:flex-row sm:gap-10">
            <p className="w-36 shrink-0 font-mono text-xs text-foreground-subtle sm:pt-1">
              {achievement.period || "—"}
            </p>
            <div className="min-w-0">
              <h2 className="text-xl leading-snug text-foreground">
                {isExternalUrl(linkHref) ? (
                  <a
                    href={linkHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline-offset-4 transition-colors duration-150 hover:text-accent hover:underline"
                  >
                    {achievement.title}
                    <ExternalLink className="ml-1.5 inline-block size-3.5 text-foreground-subtle" aria-hidden />
                  </a>
                ) : (
                  achievement.title
                )}
              </h2>
              {achievement.detail ? (
                <p className="mt-2 text-sm leading-relaxed text-foreground-muted">
                  {achievement.detail}
                </p>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
