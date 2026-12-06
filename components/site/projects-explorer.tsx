"use client";

import { useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { Route } from "next";
import { ProjectCard, type ProjectCardData } from "@/components/site/project-card";
import { SiteEmpty } from "@/components/site/site-empty";
import { Select } from "@/components/ui/form";

type SortKey = "curated" | "featured" | "recent" | "title";

const SORT_LABELS: Record<SortKey, string> = {
  curated: "Curated order",
  featured: "Featured first",
  recent: "Recently updated",
  title: "Title A–Z",
};

function readSort(value: string | null): SortKey {
  return value && value in SORT_LABELS ? (value as SortKey) : "curated";
}

/**
 * Filtering happens client-side against the already-public project list, so the
 * /projects route stays fully static while ?tech= and ?sort= still work, share
 * in a URL, and survive a reload. The URL is the source of truth for state.
 */
export function ProjectsExplorer({ projects }: { projects: ProjectCardData[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const activeTech = searchParams.get("tech");
  const sort = readSort(searchParams.get("sort"));

  const techOptions = useMemo(() => {
    const set = new Set<string>();
    for (const project of projects) {
      for (const tech of project.technologies) set.add(tech);
    }
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [projects]);

  const visible = useMemo(() => {
    const filtered = activeTech
      ? projects.filter((project) =>
          project.technologies.some(
            (tech) => tech.toLowerCase() === activeTech.toLowerCase(),
          ),
        )
      : [...projects];

    switch (sort) {
      case "featured":
        filtered.sort((a, b) => Number(b.featured) - Number(a.featured));
        break;
      case "recent":
        filtered.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        break;
      case "title":
        filtered.sort((a, b) => a.title.localeCompare(b.title));
        break;
      default:
        // Curated order is the order the owner set with sortOrder — the array
        // as delivered by the cached list.
        break;
    }
    return filtered;
  }, [projects, activeTech, sort]);

  function applyPatch(patch: { tech?: string | null; sort?: SortKey }) {
    const next = new URLSearchParams(searchParams.toString());
    if (patch.tech === null || patch.tech === "all") next.delete("tech");
    else if (patch.tech !== undefined) next.set("tech", patch.tech);
    if (patch.sort) {
      if (patch.sort === "curated") next.delete("sort");
      else next.set("sort", patch.sort);
    }
    const qs = next.toString();
    router.replace((qs ? `${pathname}?${qs}` : pathname) as Route, { scroll: false });
  }

  if (projects.length === 0) {
    return (
      <SiteEmpty
        title="No published projects yet"
        description="Work appears here when it is marked public in the vault. Nothing has been released yet."
        backHref="/contact"
        backLabel="Say hello"
      />
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="min-w-0">
          <p className="eyebrow">Filter by technology</p>
          <ul className="mt-3 flex flex-wrap gap-2" aria-label="Technology filters">
            <li>
              <FilterChip
                label="All"
                active={!activeTech}
                onClick={() => applyPatch({ tech: null })}
              />
            </li>
            {techOptions.map((tech) => (
              <li key={tech}>
                <FilterChip
                  label={tech}
                  active={activeTech?.toLowerCase() === tech.toLowerCase()}
                  onClick={() => applyPatch({ tech })}
                />
              </li>
            ))}
          </ul>
        </div>

        <form
          className="w-56 max-w-full shrink-0"
          onSubmit={(event) => event.preventDefault()}
        >
          <Select
            label="Sort"
            value={sort}
            options={(Object.keys(SORT_LABELS) as SortKey[]).map((key) => ({
              value: key,
              label: SORT_LABELS[key],
            }))}
            onChange={(event) =>
              applyPatch({ sort: readSort(event.target.value) })
            }
          />
        </form>
      </div>

      <p role="status" className="sr-only">
        Showing {visible.length} of {projects.length} projects
        {activeTech ? ` for ${activeTech}` : ""}.
      </p>

      {visible.length === 0 ? (
        <SiteEmpty
          title="Nothing matches that filter"
          description={`No published project is tagged “${activeTech}”. Clear the filter to see the full set.`}
          backHref={pathname}
          backLabel="Clear filter"
        />
      ) : (
        <div className="grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((project) => (
            <ProjectCard key={project.slug} project={project} />
          ))}
        </div>
      )}
    </div>
  );
}

function FilterChip({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={[
        "rounded-sm border px-2.5 py-1 text-xs transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2",
        active
          ? "border-accent/60 bg-accent/10 font-medium text-accent"
          : "border-border bg-surface text-foreground-muted hover:border-border-strong hover:text-foreground",
      ].join(" ")}
    >
      {label}
    </button>
  );
}
