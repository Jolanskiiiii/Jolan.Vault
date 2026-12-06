import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  CircleDashed,
  CornerUpLeft,
  Plus,
} from "lucide-react";
import { requireOwner } from "@/lib/auth/dal";
import { listProjectOptions } from "@/lib/data/projects";
import {
  COLUMN_LABELS,
  getTask,
  loadTasks,
  listLinkableRecords,
  parentOptionsFrom,
  readTaskLinks,
  subtasksOf,
  tagFacets,
  taskProgress,
  dueBounds,
  isOverdue,
} from "@/lib/data/tasks";
import { buttonClasses } from "@/components/ui/button";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/surface";
import { Badge, EmptyState, ErrorState, ProgressBar, type BadgeTone } from "@/components/ui/status";
import { EditTaskDialog } from "@/components/tasks/edit-task-dialog";
import { DeleteTaskButton, ToggleCompleteButton } from "@/components/tasks/task-actions";
import { TaskLinkManager } from "@/components/tasks/task-link-manager";
import { formatDate } from "@/lib/utils";
import { type Task, type TaskPriority } from "@/types/models";

export const metadata = { title: "Task" };

const PRIORITY_TONE: Record<TaskPriority, BadgeTone> = {
  Low: "neutral",
  Medium: "info",
  High: "warning",
  Critical: "danger",
};

export default async function TaskDetailPage({
  params,
}: {
  params: Promise<{ taskId: string }>;
}) {
  const owner = await requireOwner();
  const { taskId } = await params;

  const task = await getTask(owner.uid, taskId).catch((error: unknown) => {
    console.error("[tasks] detail read failed", error);
    return undefined;
  });

  if (task === undefined) {
    return (
      <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6 lg:px-8">
        <BackLink />
        <ErrorState
          className="mt-6"
          title="This task could not be read"
          message="Firestore is unreachable or the backend credentials are missing. Nothing was changed."
        />
      </div>
    );
  }

  if (task === null) notFound();

  const [projects, taskSet, linkables] = await Promise.all([
    listProjectOptions(owner.uid),
    loadTasks(owner.uid),
    listLinkableRecords(owner.uid),
  ]);

  const titles = Object.fromEntries(projects.map((project) => [project.id, project.title]));
  const links = await readTaskLinks(owner.uid, task);

  const project = task.projectId ? (projects.find((row) => row.id === task.projectId) ?? null) : null;
  const parent = task.parentTaskId
    ? (taskSet.rows.find((row) => row.id === task.parentTaskId) ?? null)
    : null;
  const subtasks = subtasksOf(taskSet.rows, task.id);
  const subtaskProgress = taskProgress(subtasks, taskSet.truncated);
  const overdue = isOverdue(task, dueBounds());

  const [linkedFiles, linkedNotes] = [
    links.files.map((file) => ({ id: file.id, label: file.name || file.storagePath })),
    links.notes.map((note) => ({ id: note.id, label: note.title || "Untitled note" })),
  ];

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
      <BackLink />

      <PageHeader
        title={task.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <Badge tone={task.status === "Completed" ? "success" : "neutral"}>
              {COLUMN_LABELS[task.status]}
            </Badge>
            <Badge tone={PRIORITY_TONE[task.priority]}>{task.priority}</Badge>
            {project ? (
              <Link
                href={`/dashboard/projects/${project.id}`}
                className="text-foreground-muted underline-offset-2 hover:text-foreground hover:underline"
              >
                {project.title}
              </Link>
            ) : (
              <span className="text-foreground-subtle">No project</span>
            )}
            {parent ? (
              <Link
                href={`/dashboard/tasks/${parent.id}`}
                className="flex items-center gap-1 text-foreground-muted underline-offset-2 hover:text-foreground hover:underline"
              >
                <CornerUpLeft className="size-3.5" aria-hidden />
                Subtask of {parent.title}
              </Link>
            ) : null}
          </span>
        }
        actions={
          <>
            <ToggleCompleteButton
              taskId={task.id}
              completed={task.status === "Completed"}
              label={task.title}
            />
            <EditTaskDialog
              task={task}
              projectOptions={projects}
              parentOptions={parentOptionsFrom(taskSet.rows, titles, task.id)}
              tagSuggestions={tagFacets(taskSet.rows).map((entry) => entry.tag)}
            />
            <DeleteTaskButton
              taskId={task.id}
              title={task.title}
              subtaskCount={subtasks.length}
              redirectTo="/dashboard/tasks"
              variant="danger"
            />
          </>
        }
      />

      {taskSet.truncated ? (
        <p className="mt-3 flex items-center gap-2 text-xs text-warning">
          <CircleDashed className="size-3.5" aria-hidden />
          Subtask counts come from a read capped at the 1,000 most recent tasks.
        </p>
      ) : null}

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader title="Description" />
            <CardBody>
              {task.description.trim() ? (
                <p className="text-[15px] leading-relaxed whitespace-pre-line text-foreground-muted">
                  {task.description}
                </p>
              ) : (
                <p className="text-sm text-foreground-subtle">
                  Nothing written yet. Use Edit to add what done looks like.
                </p>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Subtasks"
              description={
                subtasks.length
                  ? `${subtaskProgress.completed} of ${subtaskProgress.total} done.`
                  : "A subtask is an ordinary task that points at this one."
              }
              actions={
                <Link href={`/dashboard/tasks/new?parent=${encodeURIComponent(task.id)}`} className={buttonClasses("secondary", "sm")}>
                  <Plus className="size-4" />
                  Add subtask
                </Link>
              }
            />
            <CardBody className="px-0 py-0 md:px-0">
              {subtasks.length === 0 ? (
                <div className="px-5 py-6 md:px-6">
                  <EmptyState
                    icon={CheckCircle2}
                    title="No subtasks"
                    description="Break the work down only if the pieces get checked off separately."
                  />
                </div>
              ) : (
                <>
                  <div className="px-5 pb-4 md:px-6">
                    <ProgressBar
                      value={subtaskProgress.percent}
                      label="Subtask progress"
                      tone={subtaskProgress.percent === 100 ? "success" : "accent"}
                    />
                  </div>
                  <ul className="divide-y divide-border">
                    {subtasks.map((child: Task) => (
                      <li key={child.id} className="flex items-center gap-3 px-5 py-3 md:px-6">
                        <ToggleCompleteButton
                          taskId={child.id}
                          completed={child.status === "Completed"}
                          label={child.title}
                          compact
                        />
                        <Link
                          href={`/dashboard/tasks/${child.id}`}
                          className="min-w-0 flex-1 truncate text-sm text-foreground underline-offset-2 hover:underline"
                        >
                          {child.title}
                        </Link>
                        <span className="shrink-0 text-xs text-foreground-subtle">
                          {COLUMN_LABELS[child.status]}
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Linked files and notes"
              description="Links live on the task, so removing the task never deletes the record it points at."
            />
            <CardBody>
              <TaskLinkManager
                taskId={task.id}
                linkedFiles={linkedFiles}
                linkedNotes={linkedNotes}
                missingFileIds={links.missingFileIds}
                missingNoteIds={links.missingNoteIds}
                fileChoices={linkables.files}
                noteChoices={linkables.notes}
              />
            </CardBody>
          </Card>
        </div>

        <aside className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader title="Schedule" />
            <CardBody className="flex flex-col gap-3 text-sm">
              <Meta
                label="Due"
                value={task.dueAt ? formatDate(task.dueAt, "d MMM yyyy · HH:mm") : "No due date"}
                tone={overdue ? "danger" : undefined}
                icon={overdue}
              />
              <Meta
                label="Completed"
                value={task.completedAt ? formatDate(task.completedAt, "d MMM yyyy · HH:mm") : "Not yet"}
              />
              <Meta label="Created" value={formatDate(task.createdAt, "d MMM yyyy · HH:mm")} />
              <Meta label="Updated" value={formatDate(task.updatedAt, "d MMM yyyy · HH:mm")} />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Context" />
            <CardBody className="flex flex-col gap-3 text-sm">
              <Meta label="Board position" value={`Column ${task.sortOrder}`} mono />
              <Meta
                label="Project"
                value={project ? project.title : "Unassigned — outside any project's progress"}
              />
              <Meta label="Parent" value={parent ? parent.title : "Top-level task"} />
              {task.tags.length ? (
                <div>
                  <p className="text-xs font-medium tracking-wide text-foreground-muted">Tags</p>
                  <span className="mt-1.5 flex flex-wrap gap-1.5">
                    {task.tags.map((tag) => (
                      <Link
                        key={tag}
                        href={`/dashboard/tasks?tag=${encodeURIComponent(tag)}`}
                        className="no-underline"
                      >
                        <Badge tone="neutral" className="font-mono text-[11px]">
                          {tag}
                        </Badge>
                      </Link>
                    ))}
                  </span>
                </div>
              ) : (
                <p className="text-xs text-foreground-subtle">No tags.</p>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Where this task appears" />
            <CardBody className="flex flex-col gap-2">
              <Link href="/dashboard/tasks" className={buttonClasses("ghost", "sm")}>
                All tasks
              </Link>
              {task.projectId ? (
                <Link
                  href={`/dashboard/tasks?project=${encodeURIComponent(task.projectId)}`}
                  className={buttonClasses("ghost", "sm")}
                >
                  This project only
                </Link>
              ) : null}
              {task.projectId && project ? (
                <Link href={`/dashboard/projects/${project.id}`} className={buttonClasses("ghost", "sm")}>
                  {project.title} overview
                </Link>
              ) : null}
            </CardBody>
          </Card>
        </aside>
      </div>
    </div>
  );
}

function BackLink() {
  return (
    <Link href="/dashboard/tasks" className={buttonClasses("ghost", "sm")}>
      <ArrowLeft className="size-4" />
      Tasks
    </Link>
  );
}

function Meta({
  label,
  value,
  mono = false,
  tone,
  icon = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
  tone?: "danger";
  icon?: boolean;
}) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-medium tracking-wide text-foreground-muted">{label}</p>
      <p
        className={[
          "mt-0.5 flex items-center gap-1.5 text-sm",
          mono ? "font-mono text-xs" : "",
          tone === "danger" ? "text-danger" : "text-foreground",
        ].join(" ")}
        title={value}
      >
        {icon ? <CalendarClock className="size-3.5 shrink-0" aria-hidden /> : null}
        <span className="truncate">{value}</span>
      </p>
    </div>
  );
}
