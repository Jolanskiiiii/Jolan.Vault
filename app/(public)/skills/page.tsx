import { Suspense } from "react";
import { getSiteContent } from "@/lib/data/site";
import { PageHeader, SectionHeading } from "@/components/ui/surface";
import { ErrorState } from "@/components/ui/status";
import { SkillBar } from "@/components/site/skill-bar";
import { SkeletonRows } from "@/components/ui/status";
import { SiteEmpty } from "@/components/site/site-empty";

export const metadata = {
  title: "Skills",
  description: "Working skills grouped by discipline, with honest self-assessed levels.",
};

export default function SkillsPage() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 md:py-20 lg:px-8">
      <PageHeader
        title="Skills"
        description="Grouped by discipline, in the owner's own ordering. Levels are self-assessed on a 0–100 scale — treat them as orientation, not measurement."
      />
      <div className="mt-12">
        <Suspense fallback={<SkeletonRows rows={5} />}>
          <SkillsBody />
        </Suspense>
      </div>
    </div>
  );
}

async function SkillsBody() {
  const content = await getSiteContent().catch(() => null);

  if (!content) {
    return (
      <ErrorState
        title="Content unavailable"
        message="The skills list could not be loaded right now. Please refresh."
      />
    );
  }

  if (content.skills.length === 0 && content.interests.length === 0) {
    return (
      <SiteEmpty
        title="No skills published yet"
        description="Grouped skills and interests appear here once they are added to the site content. Nothing is invented to fill the page."
        backHref="/projects"
        backLabel="See the work instead"
      />
    );
  }

  // Preserve the owner's ordering: groups appear in first-seen order, and
  // skills keep their position inside each group.
  const groups = new Map<string, typeof content.skills>();
  for (const skill of content.skills) {
    const key = skill.group?.trim() || "General";
    const bucket = groups.get(key) ?? [];
    bucket.push(skill);
    groups.set(key, bucket);
  }

  return (
    <div className="flex flex-col gap-14">
      {groups.size > 0 ? (
        <div className="grid gap-x-12 gap-y-12 md:grid-cols-2">
          {[...groups.entries()].map(([group, skills]) => (
            <section key={group} aria-labelledby={`group-${group}`}>
              <SectionHeading eyebrow="Discipline" title={group} id={`group-${group}`} compact />
              <ul className="mt-5 flex flex-col gap-4">
                {skills.map((skill) => (
                  <SkillBar key={skill.name} name={skill.name} level={skill.level} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : null}

      {content.interests.length > 0 ? (
        <section aria-labelledby="interests-heading" className="border-t border-border pt-10">
          <SectionHeading
            eyebrow="Also"
            title="Interests"
            id="interests-heading"
            compact
            description="What gets worked on when nothing has to be."
          />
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
    </div>
  );
}
