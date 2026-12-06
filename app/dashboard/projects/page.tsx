import Link from "next/link";
import type { ReactNode } from "react";
import { CircleDashed, Plus, SquareKanban, X } from "lucide-react";
import { requireOwner } from "@/lib/auth/dal";
import { listProjectsWithProgress, PROJECT_STATUS_LABELS } from "@/lib/data/projects";
import { PROJECT_STATUSES, type ProjectStatus } from "@/types/models";
import { buttonClasses } from "@/components/ui/button";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/surface";
import { Badge, EmptyState, ErrorState, ProgressBar } from "@/components/ui/status";
import { PublishToggles, StatusPicker } from "@/components/projects/project-row-controls";
import { formatDate, truncate } from "@/lib/utils";

export const metadata = { title: "Projects" };

type SearchParams = Record<string, string | string[] | undefined>;
type SortKey = "manual" | "recent" | "title" | "status";
type Visibility = "all" | "published" | "draft";

const SORT_LABELS: Record<SortKey, string> = {
  manual: "Custom order",
  recent: "Recently updated",
  title: "Title A–Z",
  status: "Status",
};

const VISIBILITIES = ["published", "draft"] as const;

function one(params: SearchParams, key: string): string {
  const value = params[key];
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const owner = await requireOwner();
  const params = await searchParams;

  const rawStatus = one(params, "status");
  const status: ProjectStatus | "all" = (PROJECT_STATUSES as readonly string[]).includes(rawStatus)
    ? (rawStatus as ProjectStatus)
    : "all";
  const tech = one(params, "tech").toLowerCase();
  const q = one(params, "q");
  const rawVisibility = one(params, "visibility");
  const visibility: Visibility = (VISIBILITIES as readonly string[]).includes(rawVisibility)
    ? (rawVisibility as Visibility)
    : "all";
  const rawSort = one(params, "sort") as SortKey;
  const sort: SortKey = (Object.keys(SORT_LABELS) as SortKey[]).includes(rawSort) ? rawSort : "manual";

  const filtersActive = Boolean(q) || status !== "all" || Boolean(tech) || visibility !== "all";

  const data = await listProjectsWithProgress(owner.uid, { status, tech, q, visibility, sort }).catch(
    (error: unknown) => {
      console.error("[projects] list read failed", error);
      return null;
    },
  );

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title="Projects"
        description="Every initiative in the workspace, with progress measured from the tasks that actually exist."
        actions={
          <Link href="/dashboard/projects/new" className={buttonClasses("primary", "md")}>
            <Plus className="size-4" />
            New project
          </Link>
        }
      />

      {!data ? (
        <ErrorState
          className="mt-6"
          title="Projects could not be read"
          message="Firestore is unreachable or the backend credentials are missing. Nothing was changed."
        />
      ) : null}

      {data ? (
        <>
          <form
            method="get"
            action="/dashboard/projects"
            aria-label="Filter projects"
            className="mt-6 flex flex-wrap items-end gap-3 rounded-md border border-border bg-surface px-4 py-4"
          >
            <div className="flex min-w-[14rem] flex-1 flex-col gap-1.5">
              <label htmlFor="projects-q" className="text-xs font-medium tracking-wide text-foreground-muted">
                Search
              </label>
              <input
                id="projects-q"
                name="q"
                defaultValue={q}
                placeholder="Title, summary, body or technology"
                className="h-9 rounded-sm border border-border bg-surface px-3 text-sm text-foreground placeholder:text-foreground-subtle focus-visible:outline-2 focus-visible:outline-offset-1"
              />
            </div>

            <FilterSelect id="projects-status" name="status" label="Status" defaultValue={status}>
              <option value="all">All statuses</option>
              {PROJECT_STATUSES.map((option) => (
                <option key={option} value={option}>
                  {PROJECT_STATUS_LABELS[option]} ({data.statusCounts[option]})
                </option>
              ))}
            </FilterSelect>

            <FilterSelect id="projects-tech" name="tech" label="Technology" defaultValue={tech}>
              <option value="">All technologies</option>
              {data.technologies.map((entry) => (
                <option key={entry.tag} value={entry.tag}>
                  {entry.tag} ({entry.count})
                </option>
              ))}
            </FilterSelect>

            <FilterSelect id="projects-visibility" name="visibility" label="Portfolio" defaultValue={visibility}>
              <option value="all">Any</option>
              <option value="published">Published only</option>
              <option value="draft">Not published</option>
            </FilterSelect>

            <FilterSelect id="projects-sort" name="sort" label="Sort" defaultValue={sort}>
              {(Object.keys(SORT_LABELS) as SortKey[]).map((key) => (
                <option key={key} value={key}>
                  {SORT_LABELS[key]}
                </option>
              ))}
            </FilterSelect>

            <div className="flex items-center gap-2">
              <button type="submit" className={buttonClasses("secondary", "md")}>
                Apply
              </button>
              {filtersActive ? (
                <Link href="/dashboard/projects" className={buttonClasses("ghost", "md")}>
                  <X className="size-4" />
                  Clear
                </Link>
              ) : null}
            </div>
          </form>

          <p role="status" className="mt-3 text-xs text-foreground-subtle">
            Showing {data.rows.length} project{data.rows.length === 1 ? "" : "s"}
            {filtersActive ? " for these filters" : ""}.
          </p>

          {data.truncated || data.taskTruncated ? (
            <p className="mt-2 flex items-center gap-2 text-xs text-warning">
              <CircleDashed className="size-3.5" aria-hidden />
              This read is capped at the 1,000 most recent records, so counts describe that window and
              not the whole collection.
            </p>
          ) : null}

          {data.rows.length === 0 ? (
            <div className="mt-6">
              {filtersActive ? (
                <EmptyState
                  icon={SquareKanban}
                  title="No projects match these filters"
                  description="Nothing fits the current status, technology and search choices. Clearing them shows everything again."
                  action={
                    <Link href="/dashboard/projects" className={buttonClasses("secondary", "md")}>
                      Clear filters
                    </Link>
                  }
                />
              ) : (
                <EmptyState
                  icon={SquareKanban}
                  title="No projects yet"
                  description="A project groups tasks, notes and files around one piece of work, and can be published to the portfolio when it is ready."
                  action={
                    <Link href="/dashboard/projects/new" className={buttonClasses("primary", "md")}>
                      <Plus className="size-4" />
                      Create the first project
                    </Link>
                  }
                />
              )}
            </div>
          ) : (
            <Card className="mt-4">
              <CardHeader
                title={`${data.rows.length} project${data.rows.length === 1 ? "" : "s"}`}
                description="Progress is completed tasks divided by all tasks on that project."
              />
              <CardBody className="px-0 py-0 md:px-0">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[54rem] border-collapse text-left text-sm">
                    <caption className="sr-only">Projects, their status and task progress</caption>
                    <thead>
                      <tr className="border-b border-border text-xs tracking-wide text-foreground-subtle uppercase">
                        <th scope="col" className="px-5 py-3 font-medium">Project</th>
                        <th scope="col" className="px-3 py-3 font-medium">Status</th>
                        <th scope="col" className="px-3 py-3 font-medium">Tasks</th>
                        <th scope="col" className="px-3 py-3 font-medium">Progress</th>
                        <th scope="col" className="px-3 py-3 font-medium">Portfolio</th>
                        <th scope="col" className="px-3 py-3 font-medium">Updated</th>
                        <th scope="col" className="px-5 py-3 text-right font-medium">Open</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.rows.map((project) => (
                        <tr
                          key={project.id}
                          className="border-b border-border/70 hover:bg-surface-elevated last:border-0"
                        >
                          <th scope="row" className="max-w-md px-5 py-3 align-top font-normal">
                            <Link
                              href={`/dashboard/projects/${project.id}`}
                              className="block truncate text-sm text-foreground underline-offset-2 hover:underline"
                            >
                              {project.title}
                            </Link>
                            <span className="mt-0.5 block truncate font-mono text-[11px] text-foreground-subtle">
                              /{project.slug}
                            </span>
                            {project.summary ? (
                              <span className="mt-1 block max-w-sm text-xs text-foreground-muted">
                                {truncate(project.summary, 96)}
                              </span>
                            ) : null}
                            {project.technologies.length ? (
                              <span className="mt-1.5 flex flex-wrap gap-1">
                                {project.technologies.slice(0, 4).map((tag) => (
                                  <Badge key={tag} tone="neutral" className="font-mono text-[10px]">
                                    {tag}
                                  </Badge>
                                ))}
                                {project.technologies.length > 4 ? (
                                  <span className="text-[10px] text-foreground-subtle">
                                    +{project.technologies.length - 4}
                                  </span>
                                ) : null}
                              </span>
                            ) : null}
                          </th>
                          <td className="px-3 py-3 align-top">
                            <StatusPicker projectId={project.id} status={project.status} />
                          </td>
                          <td className="px-3 py-3 align-top font-mono text-xs text-foreground-muted tabular-nums">
                            {project.progress.completed}/{project.progress.total}
                            {project.progress.total === 0 ? (
                              <span className="ml-1 font-sans text-foreground-subtle">none</span>
                            ) : null}
                          </td>
                          <td className="w-36 px-3 py-3 align-top">
                            <ProgressBar
                              value={project.progress.percent}
                              tone={project.status === "Completed" ? "success" : "accent"}
                            />
                          </td>
                          <td className="px-3 py-3 align-top">
                            <PublishToggles
                              projectId={project.id}
                              published={project.publishedToPortfolio}
                              featured={project.featured}
                            />
                          </td>
                          <td className="px-3 py-3 align-top text-xs text-foreground-muted">
                            {formatDate(project.updatedAt, "d MMM · HH:mm")}
                          </td>
                          <td className="px-5 py-3 text-right align-top">
                            <Link href={`/dashboard/projects/${project.id}`} className={buttonClasses("ghost", "sm")}>
                              Open
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardBody>
            </Card>
          )}
        </>
      ) : null}
    </div>
  );
}

function FilterSelect({
  id,
  name,
  label,
  defaultValue,
  children,
}: {
  id: string;
  name: string;
  label: string;
  defaultValue: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-[9rem] flex-col gap-1.5">
      <label htmlFor={id} className="text-xs font-medium tracking-wide text-foreground-muted">
        {label}
      </label>
      <select
        id={id}
        name={name}
        defaultValue={defaultValue}
        className="h-9 rounded-sm border border-border bg-surface px-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-1"
      >
        {children}
      </select>
    </div>
  );
}
