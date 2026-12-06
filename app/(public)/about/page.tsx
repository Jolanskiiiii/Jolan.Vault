import { Suspense } from "react";
import { getSiteContent } from "@/lib/data/site";
import { PageHeader, SectionHeading } from "@/components/ui/surface";
import { ErrorState } from "@/components/ui/status";
import { SiteImage } from "@/components/site/site-image";
import { TextSkeleton } from "@/components/site/skeletons";
import { SiteEmpty } from "@/components/site/site-empty";

export const metadata = {
  title: "About",
  description: "Biography, interests, education and where the work is headed.",
};

export default function AboutPage() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 md:py-20 lg:px-8">
      <PageHeader
        title="About"
        description="Biography, interests, education and where the work is headed — written by the owner, published verbatim."
      />
      <div className="mt-12">
        <Suspense fallback={<TextSkeleton lines={6} />}>
          <AboutBody />
        </Suspense>
      </div>
    </div>
  );
}

async function AboutBody() {
  const content = await getSiteContent().catch(() => null);

  if (!content) {
    return (
      <ErrorState
        title="Content unavailable"
        message="The about page could not be loaded right now. Please refresh."
      />
    );
  }

  const hasAnything =
    content.biography.length > 0 ||
    content.interests.length > 0 ||
    content.education.length > 0 ||
    content.careerGoals.length > 0 ||
    Boolean(content.profileImagePath);

  if (!hasAnything) {
    return (
      <SiteEmpty
        title="The about page is not written yet"
        description="Biography, interests, education and goals appear here once the owner fills them in."
        backHref="/"
      />
    );
  }

  return (
    <div className="flex flex-col gap-16">
      <div className="grid gap-10 md:grid-cols-12">
        {content.profileImagePath ? (
          <div className="md:col-span-4">
            <div className="relative aspect-[4/5] w-full max-w-xs overflow-hidden rounded-md border border-border bg-surface">
              <SiteImage
                storagePath={content.profileImagePath}
                alt="Portrait of Jolan"
                sizes="(max-width: 768px) 100vw, 33vw"
              />
            </div>
          </div>
        ) : null}

        {content.biography.length > 0 ? (
          <section
            aria-label="Biography"
            className={content.profileImagePath ? "md:col-span-8" : "md:col-span-12"}
          >
            <div className="flex max-w-prose flex-col gap-5">
              {content.biography.map((paragraph, index) => (
                <p
                  key={index}
                  className={
                    index === 0
                      ? "text-lg leading-relaxed text-foreground"
                      : "text-base leading-relaxed text-foreground-muted"
                  }
                >
                  {paragraph}
                </p>
              ))}
            </div>
          </section>
        ) : null}
      </div>

      {content.interests.length > 0 ? (
        <section aria-labelledby="interests-heading">
          <SectionHeading eyebrow="Off the clock" title="Interests" id="interests-heading" compact />
          <ul className="mt-5 flex flex-wrap gap-2">
            {content.interests.map((interest) => (
              <li
                key={interest}
                className="rounded-sm border border-border bg-surface px-3 py-1 text-sm text-foreground-muted"
              >
                {interest}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {content.education.length > 0 ? (
        <section aria-labelledby="education-heading">
          <SectionHeading eyebrow="Background" title="Education" id="education-heading" compact />
          <ol className="mt-5 flex flex-col divide-y divide-border border-y border-border">
            {content.education.map((entry, index) => (
              <li key={index} className="flex flex-col gap-1 py-5 sm:flex-row sm:gap-8">
                <p className="w-40 shrink-0 font-mono text-xs text-foreground-subtle sm:pt-0.5">
                  {entry.period || "—"}
                </p>
                <div className="min-w-0">
                  <p className="text-base text-foreground">{entry.institution}</p>
                  {entry.credential ? (
                    <p className="mt-0.5 text-sm text-foreground-muted">{entry.credential}</p>
                  ) : null}
                  {entry.detail ? (
                    <p className="mt-2 max-w-prose text-sm leading-relaxed text-foreground-subtle">
                      {entry.detail}
                    </p>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {content.careerGoals.length > 0 ? (
        <section aria-labelledby="goals-heading">
          <SectionHeading eyebrow="Forward" title="Career goals" id="goals-heading" compact />
          <ul className="mt-5 flex max-w-prose list-disc flex-col gap-2 pl-5 text-base leading-relaxed text-foreground-muted marker:text-accent">
            {content.careerGoals.map((goal) => (
              <li key={goal}>{goal}</li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
