import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArrowLeft, Code2, ExternalLink } from "lucide-react";
import {
  getPublishedProject,
  listPublishedProjects,
  publicProjectFields,
} from "@/lib/data/public";
import { formatDate, isExternalUrl } from "@/lib/utils";
import { buttonClasses } from "@/components/ui/button";
import { Badge, ErrorState } from "@/components/ui/status";
import { MarkdownBody } from "@/components/editor/markdown-body";
import { SiteImage } from "@/components/site/site-image";
import { ProjectCard, toProjectCardData } from "@/components/site/project-card";
import { TextSkeleton } from "@/components/site/skeletons";

/** The slug is read from the request, so this route cannot be an instant shell. */
export const instant = false;

/**
 * No `generateStaticParams` here on purpose. Under Cache Components that function
 * has to return at least one slug, which would make the build depend on the
 * database already holding a published project. The route renders per request
 * instead, reads through the cached data layer, and portfolio mutations
 * invalidate the tag so a served page never outlives its data.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const project = await getPublishedProject(slug).catch(() => null);
  if (!project) return { title: "Project" };

  const fields = publicProjectFields(project);
  return {
    title: fields.title,
    description: fields.summary || undefined,
    openGraph: {
      type: "article",
      title: fields.title,
      description: fields.summary || undefined,
      url: `/projects/${fields.slug}`,
    },
  };
}

export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 md:py-20 lg:px-8">
      <Link
        href="/projects"
        className="inline-flex items-center gap-1.5 text-sm text-foreground-muted underline-offset-4 transition-colors duration-150 hover:text-foreground hover:underline"
      >
        <ArrowLeft className="size-3.5" aria-hidden />
        All projects
      </Link>
      <div className="mt-8">
        <Suspense fallback={<TextSkeleton lines={5} />}>
          <ProjectDetail slug={slug} />
        </Suspense>
      </div>
    </div>
  );
}

async function ProjectDetail({ slug }: { slug: string }) {
  // A rejected read must not masquerade as a missing project: null means
  // "not published", an error gets the honest failure panel instead.
  const read = await getPublishedProject(slug)
    .then((project) => ({ ok: true as const, project }))
    .catch(() => ({ ok: false as const, project: null }));

  if (!read.ok) {
    return (
      <ErrorState
        title="Project unavailable"
        message="This project could not be loaded right now. Please refresh the page."
      />
    );
  }
  if (!read.project) notFound();

  const fields = publicProjectFields(read.project);
  const related = await listPublishedProjects()
    .then((all) =>
      all
        .filter((candidate) => candidate.slug !== fields.slug)
        .sort((a, b) => Number(b.featured) - Number(a.featured))
        .slice(0, 3)
        .map((candidate) => toProjectCardData(publicProjectFields(candidate))),
    )
    .catch(() => [] as ReturnType<typeof toProjectCardData>[]);

  const hasCover = Boolean(fields.coverImagePath);
  const externalLinks = [
    isExternalUrl(fields.repositoryUrl ?? "")
      ? { href: fields.repositoryUrl as string, label: "Repository", icon: Code2 }
      : null,
    isExternalUrl(fields.demoUrl ?? "")
      ? { href: fields.demoUrl as string, label: "Live demo", icon: ExternalLink }
      : null,
  ].filter(Boolean) as Array<{ href: string; label: string; icon: typeof Code2 }>;

  return (
    <article>
      <header>
        <p className="eyebrow">{fields.category || "Project"}</p>
        <h1 className="mt-4 max-w-3xl text-4xl leading-[1.1] text-foreground md:text-5xl">
          {fields.title}
        </h1>
        {fields.summary ? (
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-foreground-muted">
            {fields.summary}
          </p>
        ) : null}
        <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-3">
          <Badge tone="neutral">{fields.status}</Badge>
          {fields.featured ? <Badge tone="accent">Featured</Badge> : null}
          {fields.updatedAt ? (
            <p className="text-xs text-foreground-subtle">
              Updated {formatDate(fields.updatedAt, "d MMM yyyy")}
            </p>
          ) : null}
        </div>
      </header>

      {hasCover ? (
        <div className="relative mt-10 aspect-[21/10] w-full overflow-hidden rounded-md border border-border bg-surface">
          <SiteImage
            storagePath={fields.coverImagePath}
            alt={`${fields.title} cover`}
            priority
            sizes="(max-width: 768px) 100vw, 72rem"
          />
        </div>
      ) : null}

      <div className="mt-12 grid gap-12 lg:grid-cols-12">
        <div className="lg:col-span-8">
          {fields.body.trim() ? (
            <MarkdownBody source={fields.body} className="text-foreground-muted" />
          ) : (
            <p className="text-sm italic text-foreground-subtle">
              No long-form write-up has been published for this project yet.
            </p>
          )}
        </div>

        <aside className="flex flex-col gap-8 lg:col-span-4">
          {externalLinks.length > 0 ? (
            <div>
              <p className="eyebrow">Go further</p>
              <div className="mt-3 flex flex-col gap-2">
                {externalLinks.map((link) => (
                  <a
                    key={link.href}
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={buttonClasses("secondary", "md", "justify-start")}
                  >
                    <link.icon className="size-4" aria-hidden />
                    {link.label}
                    <ExternalLink className="ml-auto size-3.5 text-foreground-subtle" aria-hidden />
                  </a>
                ))}
              </div>
            </div>
          ) : null}

          {fields.technologies.length > 0 ? (
            <div>
              <p className="eyebrow">Built with</p>
              <ul className="mt-3 flex flex-wrap gap-1.5">
                {fields.technologies.map((tech) => (
                  <li
                    key={tech}
                    className="rounded-sm border border-border bg-surface px-2 py-0.5 font-mono text-xs text-foreground-muted"
                  >
                    {tech}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </aside>
      </div>

      {related.length > 0 ? (
        <section aria-labelledby="related-heading" className="mt-20 border-t border-border pt-12">
          <h2 id="related-heading" className="text-2xl text-foreground">
            More published work
          </h2>
          <div className="mt-8 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((candidate) => (
              <ProjectCard key={candidate.slug} project={candidate} />
            ))}
          </div>
        </section>
      ) : null}
    </article>
  );
}
