import Link from "next/link";
import { notFound } from "next/navigation";
import type { Route } from "next";
import { ArrowLeft, CheckCircle2, Code2, ExternalLink, FileText, NotebookPen, Plus } from "lucide-react";
import { requireOwner } from "@/lib/auth/dal";
import {
  getProjectDetail,
  getProjectLinkedRecords,
  listImagePaths,
  listTechnologies,
  PROJECT_STATUS_LABELS,
} from "@/lib/data/projects";
import { COLUMN_LABELS } from "@/lib/data/tasks";
import { buttonClasses } from "@/components/ui/button";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/surface";
import { Badge, EmptyState, ErrorState, ProgressBar, type BadgeTone } from "@/components/ui/status";
import { MarkdownBody } from "@/components/editor/markdown-body";
import { EditProjectDialog } from "@/components/projects/edit-project-dialog";
import { DeleteProjectDialog } from "@/components/projects/delete-project-dialog";
import { PublishToggles, StatusPicker } from "@/components/projects/project-row-controls";
import { ToggleCompleteButton } from "@/components/tasks/task-actions";
import { formatDate, truncate } from "@/lib/utils";
import type { ProjectStatus } from "@/types/models";

export const metadata = { title: "Project" };

const STATUS_TONE: Record<ProjectStatus, BadgeTone> = {
  Planning: "info",
  Active: "accent",
  OnHold: "warning",
  Completed: "success",
  Archived: "neutral",
};

export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const owner = await requireOwner();
  const { projectId } = await params;

  const detail = await getProjectDetail(owner.uid, projectId).catch((error: unknown) => {
    console.error("[projects] detail read failed", error);
    return undefined;
  });

  // `undefined` means the read itself failed; `null` means nothing lives at that
  // id or slug, which is a 404 rather than an error.
  if (detail === undefined) {
    return (
      <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6 lg:px-8">
        <BackLink />
        <ErrorState
          className="mt-6"
          title="This project could not be read"
          message="Firestore is unreachable or the backend credentials are missing. Nothing was changed."
        />
      </div>
    );
  }

  if (detail === null) notFound();

  const { project, tasks, progress, subtaskCounts, truncated } = detail;

  const [links, technologies, covers] = await Promise.all([
    getProjectLinkedRecords(owner.uid, tasks),
    listTechnologies(owner.uid),
    listImagePaths(owner.uid),
  ]);

  const subtaskTotal = Object.values(subtaskCounts).reduce((sum, entry) => sum + entry.total, 0);
  const projectTasksHref = `/dashboard/tasks?project=${encodeURIComponent(project.id)}`;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
      <BackLink />

      <PageHeader
        title={project.title}
        description={project.summary || "No summary yet."}
        actions={
          <>
            {project.publishedToPortfolio ? (
              <Link href={`/projects/${project.slug}`} className={buttonClasses("ghost", "md")}>
                <ExternalLink className="size-4" />
                Public page
              </Link>
            ) : null}
            <EditProjectDialog
              project={project}
              techSuggestions={technologies}
              coverSuggestions={covers}
            />
            <DeleteProjectDialog
              projectId={project.id}
              projectTitle={project.title}
              taskCount={progress.total}
              subtaskCount={subtaskTotal}
            />
          </>
        }
      />

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader
              title="Overview"
              description={
                truncated
                  ? "Counts below come from a read capped at the 1,000 most recent tasks."
                  : undefined
              }
            />
            <CardBody className="flex flex-col gap-5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={STATUS_TONE[project.status]}>{PROJECT_STATUS_LABELS[project.status]}</Badge>
                <Badge tone={project.publishedToPortfolio ? "success" : "neutral"}>
                  {project.publishedToPortfolio ? "Published" : "Private"}
                </Badge>
                {project.featured ? <Badge tone="accent">Featured</Badge> : null}
                {project.category ? <Badge tone="neutral">{project.category}</Badge> : null}
                <span className="font-mono text-[11px] text-foreground-subtle">/{project.slug}</span>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <Meta label="Created" value={formatDate(project.createdAt, "d MMM yyyy · HH:mm")} />
                <Meta label="Updated" value={formatDate(project.updatedAt, "d MMM yyyy · HH:mm")} />
                <Meta
                  label="Cover"
                  value={project.coverImagePath ?? "None set"}
                  mono={Boolean(project.coverImagePath)}
                />
                <Meta label="Display order" value={String(project.sortOrder)} mono />
              </div>

              {project.technologies.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {project.technologies.map((tag) => (
                    <Badge key={tag} tone="neutral" className="font-mono text-[11px]">
                      {tag}
                    </Badge>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-foreground-subtle">No technologies recorded.</p>
              )}

              <div className="flex flex-wrap gap-3 border-t border-border pt-4">
                {project.repositoryUrl ? (
                  <a
                    href={project.repositoryUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                    className={buttonClasses("secondary", "sm")}
                  >
                    <Code2 className="size-4" />
                    Repository
                  </a>
                ) : null}
                {project.demoUrl ? (
                  <a
                    href={project.demoUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                    className={buttonClasses("secondary", "sm")}
                  >
                    <ExternalLink className="size-4" />
                    Live demo
                  </a>
                ) : null}
                {!project.repositoryUrl && !project.demoUrl ? (
                  <p className="text-xs text-foreground-subtle">No external links on this project.</p>
                ) : null}
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Body"
              description="Stored as markdown and rendered from that markdown, on this page and on the portfolio."
            />
            <CardBody>
              {project.body.trim() ? (
                <MarkdownBody source={project.body} />
              ) : (
                <EmptyState
                  icon={NotebookPen}
                  title="No body yet"
                  description="Use Edit to write what this project is, why it exists and what it proves."
                />
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Tasks"
              description="Top-level tasks for this project; subtasks are counted under their parent."
              actions={
                <Link href="/dashboard/tasks/new" className={buttonClasses("secondary", "sm")}>
                  <Plus className="size-4" />
                  New task
                </Link>
              }
            />
            <CardBody className="px-0 py-0 md:px-0">
              {tasks.length === 0 ? (
                <div className="px-5 py-6 md:px-6">
                  <EmptyState
                    icon={CheckCircle2}
                    title="No tasks on this project"
                    description="Progress stays at zero until work is recorded here."
                    action={
                      <Link href="/dashboard/tasks/new" className={buttonClasses("primary", "md")}>
                        <Plus className="size-4" />
                        Add the first task
                      </Link>
                    }
                  />
                </div>
              ) : (
                <ul className="divide-y divide-border">
                  {tasks.map((task) => {
                    const subtasks = subtaskCounts[task.id];
                    return (
                      <li key={task.id} className="flex items-start gap-3 px-5 py-3 md:px-6">
                        <ToggleCompleteButton
                          taskId={task.id}
                          completed={task.status === "Completed"}
                          label={task.title}
                          reopenTo="ToDo"
                          compact
                        />
                        <div className="min-w-0 flex-1">
                          <Link
                            href={`/dashboard/tasks/${task.id}`}
                            className="block truncate text-sm text-foreground underline-offset-2 hover:underline"
                          >
                            {task.title}
                          </Link>
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-foreground-subtle">
                            <span>{COLUMN_LABELS[task.status]}</span>
                            <span className="font-mono">{task.priority}</span>
                            {task.dueAt ? <span>due {formatDate(task.dueAt, "d MMM · HH:mm")}</span> : null}
                            {subtasks ? (
                              <span className="font-mono tabular-nums">
                                {subtasks.done}/{subtasks.total} subtasks
                              </span>
                            ) : null}
                            {task.tags.length ? <span>{truncate(task.tags.join(" · "), 40)}</span> : null}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardBody>
          </Card>
        </div>

        <aside className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader title="Progress" description="Counted live from this project's tasks." />
            <CardBody className="flex flex-col gap-3">
              <ProgressBar
                value={progress.percent}
                tone={project.status === "Completed" ? "success" : "accent"}
                label={`${progress.percent}% of tasks complete`}
              />
              <dl className="grid grid-cols-3 gap-2 text-center">
                <Stat label="Done" value={progress.completed} />
                <Stat label="Open" value={progress.open} />
                <Stat label="Total" value={progress.total} />
              </dl>
              <Link href={projectTasksHref as Route} className={buttonClasses("ghost", "sm")}>
                See them in the board
              </Link>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Portfolio" description="Publishing controls the public site." />
            <CardBody className="flex flex-col gap-4">
              <PublishToggles
                projectId={project.id}
                published={project.publishedToPortfolio}
                featured={project.featured}
              />
              <StatusPicker projectId={project.id} status={project.status} />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Linked from tasks" description="Files and notes the tasks on this project point at." />
            <CardBody className="flex flex-col gap-4">
              <LinkGroup
                icon={FileText}
                title="Files"
                items={links.files.map((file) => ({
                  href: `/dashboard/vault/${file.id}`,
                  label: file.name,
                  meta: truncate(file.storagePath, 40),
                }))}
                missing={links.missingFileIds}
                empty="No files linked."
              />
              <LinkGroup
                icon={NotebookPen}
                title="Notes"
                items={links.notes.map((note) => ({
                  href: `/dashboard/notes/${note.id}`,
                  label: note.title,
                  meta: formatDate(note.updatedAt, "d MMM"),
                }))}
                missing={links.missingNoteIds}
                empty="No notes linked."
              />
            </CardBody>
          </Card>
        </aside>
      </div>
    </div>
  );
}

function BackLink() {
  return (
    <Link href="/dashboard/projects" className={buttonClasses("ghost", "sm")}>
      <ArrowLeft className="size-4" />
      Projects
    </Link>
  );
}

function Meta({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-medium tracking-wide text-foreground-muted">{label}</p>
      <p
        className={[
          "mt-0.5 truncate text-sm text-foreground",
          mono ? "font-mono text-xs" : "",
        ].join(" ")}
        title={value}
      >
        {value}
      </p>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md border border-border px-2 py-3">
      <dt className="text-[11px] tracking-wide text-foreground-subtle uppercase">{label}</dt>
      <dd className="mt-1 font-mono text-lg text-foreground tabular-nums">{value}</dd>
    </div>
  );
}

function LinkGroup({
  icon: Icon,
  title,
  items,
  missing,
  empty,
}: {
  icon: typeof FileText;
  title: string;
  items: Array<{ href: string; label: string; meta?: string }>;
  missing: string[];
  empty: string;
}) {
  return (
    <section aria-label={title} className="flex flex-col gap-2">
      <h3 className="flex items-center gap-2 text-xs font-medium tracking-wide text-foreground-muted uppercase">
        <Icon className="size-3.5" aria-hidden />
        {title}
        {items.length ? <span className="font-mono tabular-nums">{items.length}</span> : null}
      </h3>

      {items.length === 0 && missing.length === 0 ? (
        <p className="text-xs text-foreground-subtle">{empty}</p>
      ) : null}

      <ul className="flex flex-col gap-1.5">
        {items.map((item) => (
          <li key={item.href} className="min-w-0">
            <Link
              href={item.href as Route}
              className="block truncate text-sm text-foreground underline-offset-2 hover:underline"
            >
              {item.label}
            </Link>
            {item.meta ? (
              <span className="block truncate font-mono text-[11px] text-foreground-subtle">{item.meta}</span>
            ) : null}
          </li>
        ))}
        {missing.length ? (
          <li className="text-xs text-warning">
            {missing.length} link{missing.length === 1 ? "" : "s"} point at a record that no longer exists.
            Open the task to unlink {missing.length === 1 ? "it" : "them"}.
          </li>
        ) : null}
      </ul>
    </section>
  );
}
