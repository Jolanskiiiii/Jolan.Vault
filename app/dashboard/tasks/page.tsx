import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import {
  CalendarClock,
  CircleDashed,
  List,
  Plus,
  SearchX,
  SquareKanban,
  X,
} from "lucide-react";
import { requireOwner } from "@/lib/auth/dal";
import { moveTask } from "@/lib/actions/tasks";
import { projectTitleMap } from "@/lib/data/projects";
import {
  COLUMN_LABELS,
  getTaskWorkspace,
  TASK_PRIORITY_OPTIONS,
  TASK_STATUS_OPTIONS,
  type DueWindow,
  type TaskSort,
} from "@/lib/data/tasks";
import { buttonClasses } from "@/components/ui/button";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/surface";
import { Badge, EmptyState, ErrorState, type BadgeTone } from "@/components/ui/status";
import { Kanban } from "@/components/tasks/kanban";
import { DeleteTaskButton, ToggleCompleteButton } from "@/components/tasks/task-actions";
import { formatDate, truncate } from "@/lib/utils";
import {
  type Task,
  type TaskPriority,
  type TaskStatus,
} from "@/types/models";

export const metadata = { title: "Tasks" };

type SearchParams = Record<string, string | string[] | undefined>;
type View = "board" | "list";

const DUE_LABELS: Record<DueWindow, string> = {
  overdue: "Overdue",
  today: "Due today",
  week: "This week",
  none: "No due date",
};

const SORT_LABELS: Record<TaskSort, string> = {
  manual: "Board order",
  due: "Due date",
  priority: "Priority",
  updated: "Recently updated",
  created: "Newest",
};

const PRIORITY_TONE: Record<TaskPriority, BadgeTone> = {
  Low: "neutral",
  Medium: "info",
  High: "warning",
  Critical: "danger",
};

function one(params: SearchParams, key: string): string {
  const value = params[key];
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const owner = await requireOwner();
  const params = await searchParams;

  const rawView = one(params, "view");
  const view: View = rawView === "list" ? "list" : "board";

  const rawStatus = one(params, "status");
  const status: TaskStatus | "all" = TASK_STATUS_OPTIONS.some((option) => option.value === rawStatus)
    ? (rawStatus as TaskStatus)
    : "all";

  const rawPriority = one(params, "priority");
  const priority: TaskPriority | "all" = TASK_PRIORITY_OPTIONS.some((option) => option.value === rawPriority)
    ? (rawPriority as TaskPriority)
    : "all";

  const rawDue = one(params, "due");
  const due: DueWindow | "all" =
    rawDue === "all" || DUE_LABELS[rawDue as DueWindow] ? (rawDue as DueWindow | "all") : "all";

  const rawSort = one(params, "sort") as TaskSort;
  const sort: TaskSort = SORT_LABELS[rawSort] ? rawSort : "manual";

  const projectId = one(params, "project");
  const tag = one(params, "tag");
  const q = one(params, "q");
  const filters = { status, projectId, priority, tag, q, due, sort };

  const read = await projectTitleMap(owner.uid)
    .then((titles) => getTaskWorkspace(owner.uid, filters, titles))
    .catch((error: unknown) => {
      console.error("[tasks] list read failed", error);
      return null;
    });

  const hrefFor = (next: Partial<SearchParams> & { view?: View }) => {
    const search = new URLSearchParams();
    const merged: SearchParams = { view, status, project: projectId, priority, tag, q, due, sort, ...next };
    for (const [key, value] of Object.entries(merged)) {
      const single = Array.isArray(value) ? value[0] : value;
      if (!single || single === "all" || single === "manual") continue;
      search.set(key, String(single));
    }
    const query = search.toString();
    return `/dashboard/tasks${query ? `?${query}` : ""}`;
  };

  const visibleCount = read
    ? view === "board"
      ? read.columns.reduce((sum, column) => sum + column.tasks.length, 0)
      : read.rows.length
    : 0;

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title="Tasks"
        description="One backlog for everything: drag on the board, or work the list."
        actions={
          <>
            <div role="tablist" aria-label="Task view" className="flex items-center gap-1 rounded-md border border-border p-1">
              <ViewTab active={view === "board"} href={hrefFor({ view: "board" })}>
                <SquareKanban className="size-4" aria-hidden />
                Board
              </ViewTab>
              <ViewTab active={view === "list"} href={hrefFor({ view: "list" })}>
                <List className="size-4" aria-hidden />
                List
              </ViewTab>
            </div>
            <Link href="/dashboard/tasks/new" className={buttonClasses("primary", "md")}>
              <Plus className="size-4" />
              New task
            </Link>
          </>
        }
      />

      {!read ? (
        <ErrorState
          className="mt-6"
          title="Tasks could not be read"
          message="Firestore is unreachable or the backend credentials are missing. Nothing was changed."
        />
      ) : (
        <>
          <form
            method="get"
            action="/dashboard/tasks"
            aria-label="Filter tasks"
            className="mt-6 flex flex-wrap items-end gap-3 rounded-md border border-border bg-surface px-4 py-4"
          >
            <input type="hidden" name="view" value={view} />

            <div className="flex min-w-[14rem] flex-1 flex-col gap-1.5">
              <label htmlFor="tasks-q" className="text-xs font-medium tracking-wide text-foreground-muted">
                Search
              </label>
              <input
                id="tasks-q"
                name="q"
                defaultValue={q}
                placeholder="Title, description or tag"
                className="h-9 rounded-sm border border-border bg-surface px-3 text-sm text-foreground placeholder:text-foreground-subtle focus-visible:outline-2 focus-visible:outline-offset-1"
              />
            </div>

            <FieldSelect id="tasks-status" name="status" label="Status" value={status}>
              <option value="all">Any status</option>
              {TASK_STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label} ({read.facets.statuses[option.value as TaskStatus]})
                </option>
              ))}
            </FieldSelect>

            <FieldSelect id="tasks-priority" name="priority" label="Priority" value={priority}>
              <option value="all">Any priority</option>
              {TASK_PRIORITY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label} ({read.facets.priorities[option.value as TaskPriority]})
                </option>
              ))}
            </FieldSelect>

            <FieldSelect id="tasks-due" name="due" label="Due" value={due}>
              <option value="all">Any date</option>
              {(Object.keys(DUE_LABELS) as DueWindow[]).map((window) => (
                <option key={window} value={window}>
                  {DUE_LABELS[window]} ({read.facets.due[window]})
                </option>
              ))}
            </FieldSelect>

            <FieldSelect id="tasks-project" name="project" label="Project" value={projectId}>
              <option value="">Any project</option>
              {projectId && !read.facets.projects.some((entry) => entry.id === projectId) ? (
                <option value={projectId}>
                  {read.projectTitles[projectId] ?? "Unknown project"}
                </option>
              ) : null}
              <option value="none">Unassigned ({read.facets.unassigned})</option>
              {read.facets.projects.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {truncate(entry.title, 28)} ({entry.count})
                </option>
              ))}
            </FieldSelect>

            <FieldSelect id="tasks-tag" name="tag" label="Tag" value={tag}>
              <option value="">Any tag</option>
              {tag && !read.facets.tags.some((entry) => entry.tag === tag) ? (
                <option value={tag}>{tag}</option>
              ) : null}
              {read.facets.tags.slice(0, 30).map((entry) => (
                <option key={entry.tag} value={entry.tag}>
                  {entry.tag} ({entry.count})
                </option>
              ))}
            </FieldSelect>

            {view === "list" ? (
              <FieldSelect id="tasks-sort" name="sort" label="Sort" value={sort}>
                {(Object.keys(SORT_LABELS) as TaskSort[]).map((key) => (
                  <option key={key} value={key}>
                    {SORT_LABELS[key]}
                  </option>
                ))}
              </FieldSelect>
            ) : (
              <input type="hidden" name="sort" value={sort} />
            )}

            <div className="flex items-center gap-2">
              <button type="submit" className={buttonClasses("secondary", "md")}>
                Apply
              </button>
              {read.filtersActive ? (
                <Link href="/dashboard/tasks" className={buttonClasses("ghost", "md")}>
                  <X className="size-4" />
                  Clear
                </Link>
              ) : null}
            </div>
          </form>

          <p role="status" className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-foreground-subtle">
            <span>
              Showing {visibleCount} task{visibleCount === 1 ? "" : "s"}
              {read.filtersActive ? " for these filters" : ""}
            </span>
            <span className="font-mono tabular-nums">
              {read.progress.completed}/{read.progress.total} complete
            </span>
            {read.overdueCount ? (
              <span className="flex items-center gap-1 text-warning">
                <CalendarClock className="size-3.5" aria-hidden />
                {read.overdueCount} overdue
              </span>
            ) : null}
          </p>

          {read.truncated ? (
            <p className="mt-2 flex items-center gap-2 text-xs text-warning">
              <CircleDashed className="size-3.5" aria-hidden />
              This read is capped at the 1,000 most recent tasks, so counts describe that window and
              not the whole collection.
            </p>
          ) : null}

          {read.progress.total === 0 ? (
            <div className="mt-6">
              <EmptyState
                icon={SquareKanban}
                title="No tasks yet"
                description="Tasks are the smallest unit of work here: they belong to a project, can be nested under another task, and can link files and notes."
                action={
                  <Link href="/dashboard/tasks/new" className={buttonClasses("primary", "md")}>
                    <Plus className="size-4" />
                    Create the first task
                  </Link>
                }
              />
            </div>
          ) : view === "board" ? (
            read.columns.every((column) => column.tasks.length === 0) ? (
              <div className="mt-6">
                <NoMatch href="/dashboard/tasks" active={read.filtersActive} />
              </div>
            ) : (
              <div className="mt-6">
                <Kanban
                  columns={read.columns}
                  moveTask={moveTask}
                  projectTitles={read.projectTitles}
                  subtaskCounts={read.subtaskCounts}
                  overdueIds={read.overdueIds}
                />
              </div>
            )
          ) : read.rows.length === 0 ? (
            <div className="mt-6">
              <NoMatch href="/dashboard/tasks" active={read.filtersActive} />
            </div>
          ) : (
            <Card className="mt-4">
              <CardHeader
                title={`${read.rows.length} task${read.rows.length === 1 ? "" : "s"}`}
                description="Completing or deleting here writes through to the board."
              />
              <CardBody className="px-0 py-0 md:px-0">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[58rem] border-collapse text-left text-sm">
                    <caption className="sr-only">Tasks, their project, status and due date</caption>
                    <thead>
                      <tr className="border-b border-border text-xs tracking-wide text-foreground-subtle uppercase">
                        <th scope="col" className="px-5 py-3 font-medium">Task</th>
                        <th scope="col" className="px-3 py-3 font-medium">Project</th>
                        <th scope="col" className="px-3 py-3 font-medium">Status</th>
                        <th scope="col" className="px-3 py-3 font-medium">Priority</th>
                        <th scope="col" className="px-3 py-3 font-medium">Due</th>
                        <th scope="col" className="px-3 py-3 font-medium">Updated</th>
                        <th scope="col" className="px-5 py-3 text-right font-medium">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {read.rows.map((task: Task) => {
                        const overdue = read.overdueIds.includes(task.id);
                        return (
                          <tr
                            key={task.id}
                            className="border-b border-border/70 hover:bg-surface-elevated last:border-0"
                          >
                            <th scope="row" className="max-w-md px-5 py-3 align-top font-normal">
                              <div className="flex items-start gap-2">
                                <ToggleCompleteButton
                                  taskId={task.id}
                                  completed={task.status === "Completed"}
                                  label={task.title}
                                  compact
                                />
                                <div className="min-w-0">
                                  <Link
                                    href={`/dashboard/tasks/${task.id}`}
                                    className="block truncate text-sm text-foreground underline-offset-2 hover:underline"
                                  >
                                    {task.title}
                                  </Link>
                                  {task.description ? (
                                    <span className="mt-0.5 block max-w-sm text-xs text-foreground-muted">
                                      {truncate(task.description, 90)}
                                    </span>
                                  ) : null}
                                  <span className="mt-1 flex flex-wrap items-center gap-1.5">
                                    {task.parentTaskId ? <Badge tone="neutral">Subtask</Badge> : null}
                                    {task.tags.slice(0, 3).map((entry) => (
                                      <Badge key={entry} tone="neutral" className="font-mono text-[10px]">
                                        {entry}
                                      </Badge>
                                    ))}
                                    {task.tags.length > 3 ? (
                                      <span className="text-[10px] text-foreground-subtle">
                                        +{task.tags.length - 3}
                                      </span>
                                    ) : null}
                                  </span>
                                </div>
                              </div>
                            </th>
                            <td className="px-3 py-3 align-top text-xs">
                              {task.projectId ? (
                                <Link
                                  href={hrefFor({ project: task.projectId, status: "all" }) as Route}
                                  className="block max-w-[12rem] truncate text-foreground-muted underline-offset-2 hover:text-foreground hover:underline"
                                >
                                  {read.projectTitles[task.projectId] ?? "Unknown project"}
                                </Link>
                              ) : (
                                <span className="text-foreground-subtle">Unassigned</span>
                              )}
                            </td>
                            <td className="px-3 py-3 align-top text-xs text-foreground-muted">
                              {COLUMN_LABELS[task.status]}
                            </td>
                            <td className="px-3 py-3 align-top">
                              <Badge tone={PRIORITY_TONE[task.priority]}>{task.priority}</Badge>
                            </td>
                            <td
                              className={[
                                "px-3 py-3 align-top text-xs",
                                overdue ? "text-danger" : "text-foreground-muted",
                              ].join(" ")}
                            >
                              {task.dueAt ? formatDate(task.dueAt, "d MMM · HH:mm") : "—"}
                            </td>
                            <td className="px-3 py-3 align-top text-xs text-foreground-muted">
                              {formatDate(task.updatedAt, "d MMM · HH:mm")}
                            </td>
                            <td className="px-5 py-3 align-top">
                              <div className="flex items-center justify-end gap-1">
                                <Link
                                  href={`/dashboard/tasks/${task.id}`}
                                  className={buttonClasses("ghost", "sm")}
                                >
                                  Open
                                </Link>
                                <DeleteTaskButton
                                  taskId={task.id}
                                  title={task.title}
                                  subtaskCount={read.subtaskCounts[task.id]?.total ?? 0}
                                />
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </CardBody>
            </Card>
          )}
        </>
      )}
    </div>
  );
}

function ViewTab({
  active,
  href,
  children,
}: {
  active: boolean;
  href: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href as Route}
      role="tab"
      aria-selected={active}
      className={[
        "flex items-center gap-1.5 rounded-sm px-3 py-1.5 text-sm transition-colors",
        active ? "bg-surface-elevated text-foreground" : "text-foreground-muted hover:text-foreground",
      ].join(" ")}
    >
      {children}
    </Link>
  );
}

function NoMatch({ href, active }: { href: string; active: boolean }) {
  return (
    <EmptyState
      icon={SearchX}
      title={active ? "No tasks match these filters" : "Nothing in this view"}
      description={
        active
          ? "Nothing fits the current status, project, tag or due choices. Clearing them shows everything again."
          : "There are no tasks to show right now."
      }
      action={
        active ? (
          <Link href={href as Route} className={buttonClasses("secondary", "md")}>
            Clear filters
          </Link>
        ) : (
          <Link href="/dashboard/tasks/new" className={buttonClasses("primary", "md")}>
            <Plus className="size-4" />
            New task
          </Link>
        )
      }
    />
  );
}

function FieldSelect({
  id,
  name,
  label,
  value,
  children,
}: {
  id: string;
  name: string;
  label: string;
  value: string;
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
        defaultValue={value}
        className="h-9 rounded-sm border border-border bg-surface px-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-1"
      >
        {children}
      </select>
    </div>
  );
}
