import { Suspense } from "react";
import { listPublishedProjects } from "@/lib/data/public";
import { PageHeader } from "@/components/ui/surface";
import { ErrorState } from "@/components/ui/status";
import { ProjectsExplorer } from "@/components/site/projects-explorer";
import { toProjectCardData } from "@/components/site/project-card";
import { ProjectGridSkeleton } from "@/components/site/skeletons";

export const metadata = {
  title: "Projects",
  description: "Every project published to the portfolio, filterable by technology.",
};

/**
 * The list is read once from the cached published-projects query and handed to
 * a client island for filtering, so the route stays fully prerendered while
 * ?tech= and ?sort= keep working, sharing and reloading.
 */
export default function ProjectsPage() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 md:py-20 lg:px-8">
      <PageHeader
        title="Projects"
        description="Everything released from the vault. Filter by technology or sort — the URL carries the view, so any combination can be shared."
      />
      <div className="mt-12">
        <Suspense fallback={<ProjectGridSkeleton />}>
          <ProjectsPocket />
        </Suspense>
      </div>
    </div>
  );
}

async function ProjectsPocket() {
  const projects = await listPublishedProjects().catch(() => null);

  if (!projects) {
    return (
      <ErrorState
        title="Projects unavailable"
        message="The published project list could not be loaded right now. Please refresh the page."
      />
    );
  }

  return <ProjectsExplorer projects={projects.map(toProjectCardData)} />;
}
