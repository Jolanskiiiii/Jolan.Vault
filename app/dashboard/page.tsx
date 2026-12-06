import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckSquare,
  Code2,
  FolderOpen,
  HardDrive,
  NotebookText,
  Plus,
  Sparkles,
  SquareKanban,
} from "lucide-react";
import { requireOwner } from "@/lib/auth/dal";
import { getWorkspaceSnapshot } from "@/lib/data/workspace";
import type { Task, TaskStatus } from "@/types/models";
import { Card, CardBody, CardHeader, SectionHeading } from "@/components/ui/surface";
import { Badge, EmptyState, ErrorState, ProgressBar, Skeleton } from "@/components/ui/status";
import { buttonClasses } from "@/components/ui/button";
import { formatBytes, formatDate, formatTime, percent } from "@/lib/utils";
import { QuickActions } from "@/components/dashboard/quick-actions";

export const metadata = { title: "Overview" };

const STATUS_TONE: Record<TaskStatus, "neutral" | "info" | "accent" | "warning" | "success"> = {
  Backlog: "neutral",
  ToDo: "info",
  InProgress: "accent",
  Review: "warning",
  Completed: "success",
};

const MODULES = [
  { href: "/dashboard/vault", label: "My Vault", icon: FolderOpen, key: "files" },
  { href: "/dashboard/projects", label: "Projects", icon: SquareKanban, key: "projects" },
  { href: "/dashboard/tasks", label: "Tasks", icon: CheckSquare, key: "tasks" },
  { href: "/dashboard/notes", label: "Notes", icon: NotebookText, key: "notes" },
  { href: "/dashboard/journal", label: "Journal", icon: BookOpen, key: "journal" },
  { href: "/dashboard/learning", label: "Learning", icon: Sparkles, key: "resources" },
  { href: "/dashboard/snippets", label: "Code Library", icon: Code2, key: "snippets" },
  { href: "/dashboard/calendar", label: "Calendar", icon: CalendarDays, key: "events" },
] as const;

export default async function DashboardOverviewPage() {
  const owner = await requireOwner();
  const snapshot = await getWorkspaceSnapshot(owner.uid).catch((error: unknown) => {
    console.error("[dashboard] overview read failed", error);
    return null;
  });

  const today = new Date();

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="eyebrow">{formatDate(today.toISOString(), "EEEE, d MMMM yyyy")}</p>
          <h1 className="mt-2 font-display text-3xl text-foreground sm:text-4xl">
            Welcome back, {owner.email.split("@")[0]}.
          </h1>
          <p className="mt-1 text-sm text-foreground-muted">{owner.email}</p>
        </div>
        <QuickActions />
      </div>

      {!snapshot ? (
        <ErrorState
          className="mt-6"
          title="The workspace could not be read"
          message="Firestore is unreachable or the backend credentials are missing. The rest of the dashboard shell still loads."
        />
      ) : null}

      {snapshot ? (
        <>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {MODULES.map((module) => {
              const Icon = module.icon;
              const count = snapshot.totals[module.key];
              return (
                <Link
                  key={module.href}
                  href={module.href}
                  className="group rounded-md border border-border bg-surface p-4 transition-colors duration-150 hover:border-border-strong hover:bg-surface-elevated"
                >
                  <div className="flex items-center justify-between">
                    <Icon className="size-4 text-foreground-subtle" />
                    <ArrowRight className="size-4 text-foreground-subtle opacity-0 transition-opacity duration-150 group-hover:opacity-100" />
                  </div>
                  <p className="mt-4 font-display text-3xl text-foreground tabular-nums">{count}</p>
                  <p className="mt-1 text-xs tracking-wide text-foreground-muted uppercase">
                    {module.label}
                  </p>
                </Link>
              );
            })}
          </div>

          <Card className="mt-4">
            <CardHeader
              title="Storage"
              description={`${formatBytes(snapshot.storage.usedBytes)} of ${formatBytes(
                snapshot.storage.quotaBytes,
              )} used across ${snapshot.storage.fileCount} file${
                snapshot.storage.fileCount === 1 ? "" : "s"
              }`}
            />
            <CardBody className="space-y-3">
              <ProgressBar
                value={percent(snapshot.storage.usedBytes, snapshot.storage.quotaBytes)}
                tone={snapshot.storage.usedBytes > snapshot.storage.quotaBytes ? "danger" : "accent"}
              />
              <p className="text-xs text-foreground-subtle">
                The quota is a workspace budget you set in Settings; it is enforced on upload, not by
                Firebase.
              </p>
            </CardBody>
          </Card>

          <div className="mt-10 grid gap-6 lg:grid-cols-2">
            <section aria-labelledby="overdue-heading">
              <SectionHeading
                compact
                id="overdue-heading"
                title="Overdue"
                description="Past their due date and not completed"
              />
              <TaskList tasks={snapshot.overdue} emptyLabel="Nothing is overdue." />
            </section>

            <section aria-labelledby="due-soon-heading">
              <SectionHeading
                compact
                id="due-soon-heading"
                title="Due this week"
                description="Through the next seven days"
              />
              <TaskList tasks={snapshot.dueSoon} emptyLabel="Nothing is scheduled to land this week." />
            </section>
          </div>

          <div className="mt-10 grid gap-6 lg:grid-cols-2">
            <section aria-labelledby="upcoming-heading">
              <SectionHeading compact id="upcoming-heading" title="Next seven days" />
              {snapshot.upcoming.length === 0 ? (
                <EmptyState
                  icon={CalendarDays}
                  title="No events ahead"
                  description="Anything you add to the calendar within a week shows up here."
                  action={
                    <Link href="/dashboard/calendar" className={buttonClasses("secondary", "sm")}>
                      Open calendar
                    </Link>
                  }
                />
              ) : (
                <ul className="divide-y divide-border rounded-md border border-border bg-surface">
                  {snapshot.upcoming.map((event) => (
                    <li key={event.id} className="flex items-center gap-4 px-4 py-3">
                      <div className="w-14 shrink-0 text-center">
                        <p className="font-display text-lg text-foreground leading-none">
                          {formatDate(event.startAt, "d")}
                        </p>
                        <p className="mt-1 text-[11px] tracking-wide text-foreground-subtle uppercase">
                          {formatDate(event.startAt, "MMM")}
                        </p>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm text-foreground">{event.title}</p>
                        <p className="mt-0.5 text-xs text-foreground-muted">
                          {event.allDay ? "All day" : formatTime(event.startAt)}
                          {event.location ? ` · ${event.location}` : ""}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section aria-labelledby="focus-heading">
              <SectionHeading compact id="focus-heading" title="Active work" description="Projects in play" />
              {snapshot.focusProjects.length === 0 ? (
                <EmptyState
                  icon={SquareKanban}
                  title="No projects in flight"
                  description="Create a project to group tasks, notes and files around it."
                  action={
                    <Link href="/dashboard/projects/new" className={buttonClasses("secondary", "sm")}>
                      <Plus className="size-3.5" />
                      New project
                    </Link>
                  }
                />
              ) : (
                <ul className="space-y-2">
                  {snapshot.focusProjects.map((project) => (
                    <li key={project.id}>
                      <Link
                        href={`/dashboard/projects/${project.id}`}
                        className="flex items-center justify-between gap-4 rounded-md border border-border bg-surface px-4 py-3 hover:border-border-strong hover:bg-surface-elevated"
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-sm text-foreground">
                            {project.title}
                          </span>
                          <span className="mt-0.5 block truncate text-xs text-foreground-muted">
                            {project.summary || "No summary yet"}
                          </span>
                        </span>
                        <Badge tone={project.status === "Active" ? "accent" : "info"}>
                          {project.status}
                        </Badge>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <div className="mt-10 grid gap-6 lg:grid-cols-2">
            <section aria-labelledby="notes-heading">
              <SectionHeading compact id="notes-heading" title="Recently edited notes" />
              {snapshot.recentNotes.length === 0 ? (
                <EmptyState
                  icon={NotebookText}
                  title="No notes yet"
                  description="Notes hold the thinking that does not belong to one task."
                  action={
                    <Link href="/dashboard/notes" className={buttonClasses("secondary", "sm")}>
                      Write a note
                    </Link>
                  }
                />
              ) : (
                <ul className="divide-y divide-border rounded-md border border-border bg-surface">
                  {snapshot.recentNotes.map((note) => (
                    <li key={note.id}>
                      <Link
                        href={`/dashboard/notes/${note.id}`}
                        className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-surface-hover"
                      >
                        <span className="min-w-0 truncate text-sm text-foreground">{note.title}</span>
                        <span className="shrink-0 text-xs text-foreground-subtle">
                          {formatDate(note.updatedAt, "d MMM")}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section aria-labelledby="files-heading">
              <SectionHeading compact id="files-heading" title="Recently touched files" />
              {snapshot.recentFiles.length === 0 ? (
                <EmptyState
                  icon={HardDrive}
                  title="Vault is empty"
                  description="Upload source files, references or exports to keep them with the workspace."
                  action={
                    <Link href="/dashboard/vault" className={buttonClasses("secondary", "sm")}>
                      Open vault
                    </Link>
                  }
                />
              ) : (
                <ul className="divide-y divide-border rounded-md border border-border bg-surface">
                  {snapshot.recentFiles.map((file) => (
                    <li key={file.id} className="flex items-center justify-between gap-4 px-4 py-3">
                      <span className="min-w-0 truncate text-sm text-foreground">{file.name}</span>
                      <span className="shrink-0 text-xs text-foreground-subtle">
                        {formatBytes(file.sizeBytes)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      ) : (
        <div className="mt-8 space-y-4">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      )}
    </div>
  );
}

function TaskList({ tasks, emptyLabel }: { tasks: Task[]; emptyLabel: string }) {
  if (tasks.length === 0) {
    return <EmptyState icon={CheckSquare} title="All clear" description={emptyLabel} />;
  }

  return (
    <ul className="divide-y divide-border rounded-md border border-border bg-surface">
      {tasks.map((task) => (
        <li key={task.id}>
          <Link
            href={`/dashboard/tasks/${task.id}`}
            className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-surface-hover"
          >
            <span className="min-w-0">
              <span className="block truncate text-sm text-foreground">{task.title}</span>
              <span className="mt-0.5 block text-xs text-foreground-muted">
                {task.dueAt ? `Due ${formatDate(task.dueAt, "d MMM · HH:mm")}` : "No due date"}
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-2">
              <Badge tone={STATUS_TONE[task.status]}>{task.status}</Badge>
              <Badge tone={task.priority === "Critical" ? "danger" : "neutral"}>{task.priority}</Badge>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
