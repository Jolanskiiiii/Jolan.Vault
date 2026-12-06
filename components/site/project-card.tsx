import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { formatDate, truncate } from "@/lib/utils";
import { SiteImage } from "@/components/site/site-image";

/** Serialized shape handed from the server pages to cards and the explorer. */
export type ProjectCardData = {
  slug: string;
  title: string;
  summary: string;
  technologies: string[];
  coverImagePath: string | null;
  featured: boolean;
  status: string;
  category: string | null;
  updatedAt: string;
};

/** Structural so this module never pulls the server-only data layer client-side. */
export function toProjectCardData(project: {
  slug: string;
  title: string;
  summary?: string;
  technologies?: string[];
  coverImagePath?: string | null;
  featured?: boolean;
  status?: string;
  category?: string | null;
  updatedAt?: string;
}): ProjectCardData {
  return {
    slug: project.slug,
    title: project.title,
    summary: project.summary ?? "",
    technologies: project.technologies ?? [],
    coverImagePath: project.coverImagePath ?? null,
    featured: Boolean(project.featured),
    status: project.status ?? "",
    category: project.category ?? null,
    updatedAt: project.updatedAt ?? "",
  };
}

/**
 * Editorial card: cover, title, one honest sentence, technology metadata.
 * The whole card is a single link, so keyboard users get one tab stop.
 */
export function ProjectCard({
  project,
  priority = false,
}: {
  project: ProjectCardData;
  priority?: boolean;
}) {
  const shownTech = project.technologies.slice(0, 4);
  const extraTech = project.technologies.length - shownTech.length;

  return (
    <article className="group/card flex flex-col">
      <Link
        href={`/projects/${project.slug}`}
        className="flex flex-col focus-visible:outline-none"
      >
        <span
          aria-hidden
          className="relative block aspect-[16/10] w-full overflow-hidden rounded-md border border-border bg-surface"
        >
          {project.coverImagePath ? (
            <SiteImage
              storagePath={project.coverImagePath}
              alt=""
              priority={priority}
              sizes="(max-width: 768px) 100vw, 33vw"
            />
          ) : (
            <span
              aria-hidden
              className="flex h-full w-full items-center justify-center font-display text-4xl text-foreground-subtle/60"
            >
              {project.title.slice(0, 1).toUpperCase()}
            </span>
          )}
        </span>

        <span className="mt-5 flex items-start justify-between gap-3">
          <span className="text-lg leading-snug text-foreground transition-colors duration-150 group-hover/card:underline group-focus-visible/card:underline group-hover/card:underline-offset-4">
            {project.title}
          </span>
          <span className="flex shrink-0 items-center gap-1.5 pt-1">
            {project.featured ? (
              <span className="rounded-sm border border-accent/40 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-widest text-accent">
                Featured
              </span>
            ) : null}
            <ArrowUpRight
              aria-hidden
              className="size-4 text-foreground-subtle transition-colors duration-150 group-hover/card:text-foreground group-focus-visible/card:text-foreground"
            />
          </span>
        </span>
      </Link>

      <p className="mt-2 text-sm leading-relaxed text-foreground-muted">
        {truncate(project.summary || project.status, 180)}
      </p>

      {shownTech.length > 0 ? (
        <ul className="mt-4 flex flex-wrap gap-1.5" aria-label="Technologies">
          {shownTech.map((tech) => (
            <li
              key={tech}
              className="rounded-sm border border-border bg-surface px-2 py-0.5 font-mono text-[11px] text-foreground-muted"
            >
              {tech}
            </li>
          ))}
          {extraTech > 0 ? (
            <li className="px-1 py-0.5 font-mono text-[11px] text-foreground-subtle">
              +{extraTech}
            </li>
          ) : null}
        </ul>
      ) : null}

      {project.updatedAt ? (
        <p className="mt-4 text-xs text-foreground-subtle">
          Updated {formatDate(project.updatedAt, "d MMM yyyy")}
        </p>
      ) : null}
    </article>
  );
}
