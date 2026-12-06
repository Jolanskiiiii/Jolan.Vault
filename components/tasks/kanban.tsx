"use client";

import type { Route } from "next";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type DragEvent,
  type KeyboardEvent,
} from "react";
import Link from "next/link";
import { GripVertical, Loader2 } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/status";
import { useToast } from "@/components/ui/toast";
import { cn, formatDate } from "@/lib/utils";
import { TASK_STATUSES, type Task, type TaskPriority, type TaskStatus } from "@/types/models";

export type KanbanColumnData = {
  status: TaskStatus;
  label: string;
  tasks: Task[];
};

type MoveResult = { ok: boolean; error?: string };

const PRIORITY_TONE: Record<TaskPriority, BadgeTone> = {
  Low: "neutral",
  Medium: "info",
  High: "warning",
  Critical: "danger",
};

const COLUMN_LABELS: Record<TaskStatus, string> = {
  Backlog: "Backlog",
  ToDo: "To do",
  InProgress: "In progress",
  Review: "Review",
  Completed: "Completed",
};

const KEYS_HINT = "kanban-keys";

/**
 * Board view for tasks.
 *
 * Two ways to move a card, because a mouse-only drag is not an interface:
 *   1. HTML5 drag-and-drop, with a visible insertion line and a live "moving" card.
 *   2. Keyboard: a column menu on every card, plus Alt + arrow keys to reorder
 *      within a column (left and right change column).
 *
 * A move is applied optimistically and handed to the `moveTask` Server Action
 * inside a transition. If the action fails, the board reverts to the last
 * server-confirmed layout and the toast says why: a card never sits somewhere
 * the database disagrees with.
 */
export function Kanban({
  columns,
  moveTask,
  projectTitles = {},
  subtaskCounts = {},
  overdueIds = [],
  basePath = "/dashboard/tasks",
}: {
  columns: KanbanColumnData[];
  moveTask: (taskId: string, status: TaskStatus, orderedNeighbourId: string | null) => Promise<MoveResult>;
  projectTitles?: Record<string, string>;
  subtaskCounts?: Record<string, { done: number; total: number }>;
  overdueIds?: string[];
  basePath?: string;
}) {
  const { notify } = useToast();
  const [layout, setLayout] = useState(columns);
  const [dragging, setDragging] = useState<string | null>(null);
  const [target, setTarget] = useState<{ status: TaskStatus; index: number } | null>(null);
  const [movingId, setMovingId] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [, startTransition] = useTransition();

  /** The last layout the server agreed with, kept as state so a failed move can return to it. */
  const [confirmed, setConfirmed] = useState(columns);
  const focusAfter = useRef<string | null>(null);
  const overdue = useMemo(() => new Set(overdueIds), [overdueIds]);

  // A key over the server-supplied order: when that order changes (an action
  // re-rendered the route) the local copy is replaced, but a re-render with the
  // same ids in the same places must not interrupt an in-flight drag.
  const revision = useMemo(
    () =>
      columns
        .map((column) => `${column.status}:${column.tasks.map((task) => task.id).join(",")}`)
        .join("|"),
    [columns],
  );

  const [syncedRevision, setSyncedRevision] = useState(revision);
  if (syncedRevision !== revision) {
    setSyncedRevision(revision);
    setConfirmed(columns);
    setLayout(columns);
  }

  // A keyboard move relocates the card in the tree, which drops focus with it.
  useEffect(() => {
    if (movingId || !focusAfter.current) return;
    const id = focusAfter.current;
    focusAfter.current = null;
    document.querySelector<HTMLElement>(`[data-task-card="${cssEscape(id)}"]`)?.focus();
  }, [movingId]);

  function commitMove(task: Task, status: TaskStatus, index: number, message: string) {
    const previous = confirmed;
    const destination = previous.find((entry) => entry.status === status);
    const withoutDragged = (destination?.tasks ?? []).filter((entry) => entry.id !== task.id);
    const clamped = Math.max(0, Math.min(index, withoutDragged.length));
    // The action wants the card the moved task lands *after*, not an index.
    const neighbourId = clamped === 0 ? null : (withoutDragged[clamped - 1]?.id ?? null);

    setLayout((current) => layoutWithMove(current, task, status, clamped));
    setMovingId(task.id);
    setAnnouncement(message);

    startTransition(async () => {
      let result: MoveResult | undefined;
      try {
        result = await moveTask(task.id, status, neighbourId);
      } catch (error) {
        console.error("[kanban] move failed", error);
        result = { ok: false, error: "The move could not be saved." };
      }

      setMovingId(null);

      if (!result?.ok) {
        setLayout(confirmed);
        setAnnouncement("");
        notify("error", "Move reverted", result?.error ?? "The task could not be moved.");
        return;
      }

      setConfirmed((current) => layoutWithMove(current, task, status, clamped));
    });
  }

  function onCardKeyDown(event: KeyboardEvent<HTMLElement>, column: KanbanColumnData, task: Task) {
    if (!event.altKey) return;
    const columnTasks = layout.find((entry) => entry.status === column.status)?.tasks ?? [];
    const position = columnTasks.findIndex((entry) => entry.id === task.id);
    const columnIndex = layout.findIndex((entry) => entry.status === column.status);

    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      const next = position + (event.key === "ArrowUp" ? -1 : 1);
      if (next < 0 || next >= columnTasks.length) return;
      focusAfter.current = task.id;
      commitMove(task, column.status, next, `${task.title} moved to position ${next + 1} of ${columnTasks.length}`);
      return;
    }

    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      const destination = layout[columnIndex + (event.key === "ArrowLeft" ? -1 : 1)];
      if (!destination) return;
      focusAfter.current = task.id;
      commitMove(
        task,
        destination.status,
        destination.tasks.filter((entry) => entry.id !== task.id).length,
        `${task.title} moved to ${destination.label}`,
      );
    }
  }

  function allowDrop(event: DragEvent<HTMLElement>, status: TaskStatus, index: number) {
    if (!dragging) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    if (target?.status === status && target.index === index) return;
    setTarget({ status, index });
  }

  function handleDrop(event: DragEvent<HTMLElement>, column: KanbanColumnData) {
    event.preventDefault();
    const id = event.dataTransfer.getData("text/plain") || dragging;
    const task = layout.flatMap((entry) => entry.tasks).find((entry) => entry.id === id);
    const index =
      target && target.status === column.status ? target.index : column.tasks.length;
    setDragging(null);
    setTarget(null);
    if (!task) return;
    commitMove(task, column.status, index, `${task.title} moved to ${column.label}`);
  }

  return (
    <div>
      <p id={KEYS_HINT} className="mb-3 text-xs leading-relaxed text-foreground-subtle">
        Drag a card between columns. Keyboard: focus a card and use the column menu below it, or Alt
        with the up and down arrow keys to reorder, left and right to change column.
      </p>

      <div aria-live="polite" className="sr-only">
        {announcement}
      </div>

      <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-5">
        {layout.map((column) => {
          const isTargetColumn = target !== null && target.status === column.status;
          const trailingLine = isTargetColumn && target.index === column.tasks.length;

          return (
            <section
              key={column.status}
              aria-labelledby={`kanban-${column.status}`}
              onDragOver={(event) => allowDrop(event, column.status, column.tasks.length)}
              onDrop={(event) => handleDrop(event, column)}
              className={cn(
                "flex min-h-[15rem] flex-col rounded-md border bg-surface transition-colors duration-150",
                isTargetColumn ? "border-border-strong" : "border-border",
              )}
            >
              <header className="flex items-center justify-between gap-2 border-b border-border px-3 py-2.5">
                <h3 id={`kanban-${column.status}`} className="text-sm font-medium text-foreground">
                  {column.label}
                </h3>
                <span className="font-mono text-xs text-foreground-muted tabular-nums">
                  {column.tasks.length}
                </span>
              </header>

              <ul role="list" className="flex flex-1 flex-col gap-2 p-2">
                {column.tasks.length === 0 ? (
                  <li className="rounded-sm border border-dashed border-border px-3 py-6 text-center text-xs text-foreground-subtle">
                    Nothing here
                  </li>
                ) : null}

                {column.tasks.map((task, index) => (
                  <li key={task.id}>
                    {isTargetColumn && target.index === index ? <Line /> : null}
                    <TaskCard
                      task={task}
                      projectName={task.projectId ? (projectTitles[task.projectId] ?? null) : null}
                      subtasks={subtaskCounts[task.id]}
                      overdue={overdue.has(task.id)}
                      moving={movingId === task.id}
                      dragging={dragging === task.id}
                      basePath={basePath}
                      onDragStart={(event) => {
                        setDragging(task.id);
                        event.dataTransfer.effectAllowed = "move";
                        event.dataTransfer.setData("text/plain", task.id);
                      }}
                      onDragEnd={() => {
                        setDragging(null);
                        setTarget(null);
                      }}
                      onDragOver={(event) => {
                        const rect = event.currentTarget.getBoundingClientRect();
                        const after = event.clientY > rect.top + rect.height / 2;
                        allowDrop(event, column.status, index + (after ? 1 : 0));
                        // Without this the column handler above re-runs and the
                        // insertion point snaps back to the end of the list.
                        event.stopPropagation();
                      }}
                      onColumnSelect={(status) => {
                        const destination = layout.find((entry) => entry.status === status);
                        if (!destination) return;
                        commitMove(
                          task,
                          status,
                          destination.tasks.filter((entry) => entry.id !== task.id).length,
                          `${task.title} moved to ${destination.label}`,
                        );
                      }}
                      onKeyDown={(event) => onCardKeyDown(event, column, task)}
                    />
                  </li>
                ))}

                {trailingLine ? (
                  <li aria-hidden className="list-none">
                    <Line />
                  </li>
                ) : null}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function Line() {
  return <div className="mb-2 h-0.5 rounded-full bg-accent" />;
}

function cssEscape(value: string): string {
  return typeof CSS !== "undefined" && CSS.escape ? CSS.escape(value) : value.replace(/[^a-zA-Z0-9_-]/g, "");
}

/**
 * The board's only mutation: lift the card out of every column, then reinsert it
 * at `index` in the target. Exported for tests because a wrong index here is a
 * silently reordered board.
 */
export function layoutWithMove(
  source: KanbanColumnData[],
  task: Task,
  status: TaskStatus,
  index: number,
): KanbanColumnData[] {
  return source
    .map((column) => ({
      ...column,
      tasks: column.tasks.filter((entry) => entry.id !== task.id),
    }))
    .map((column) => {
      if (column.status !== status) return column;
      const tasks = [...column.tasks];
      tasks.splice(Math.max(0, Math.min(index, tasks.length)), 0, { ...task, status });
      return { ...column, tasks };
    });
}

function TaskCard({
  task,
  projectName,
  subtasks,
  overdue,
  moving,
  dragging,
  basePath,
  onDragStart,
  onDragEnd,
  onDragOver,
  onKeyDown,
  onColumnSelect,
}: {
  task: Task;
  projectName: string | null;
  subtasks?: { done: number; total: number };
  overdue: boolean;
  moving: boolean;
  dragging: boolean;
  basePath: string;
  onDragStart: (event: DragEvent<HTMLElement>) => void;
  onDragEnd: () => void;
  onDragOver: (event: DragEvent<HTMLElement>) => void;
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
  onColumnSelect: (status: TaskStatus) => void;
}) {
  return (
    <article
      data-task-card={task.id}
      draggable
      tabIndex={0}
      aria-roledescription="Task card"
      aria-busy={moving || undefined}
      aria-describedby={KEYS_HINT}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragOver={onDragOver}
      onKeyDown={onKeyDown}
      className={cn(
        "rounded-md border bg-surface-elevated p-3 transition-opacity duration-150",
        "focus-visible:outline-2 focus-visible:outline-offset-2",
        dragging ? "opacity-40" : "opacity-100",
        moving ? "border-accent/50 opacity-70" : "border-border",
      )}
    >
      <div className="flex items-start gap-2">
        <GripVertical className="mt-0.5 size-3.5 shrink-0 text-foreground-subtle" aria-hidden />
        <div className="min-w-0 flex-1">
          <Link
            href={`${basePath}/${task.id}` as Route}
            className="block text-sm leading-snug text-foreground underline-offset-2 hover:underline"
          >
            {task.title || "Untitled task"}
          </Link>

          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <Badge tone={PRIORITY_TONE[task.priority]}>{task.priority}</Badge>
            {overdue ? <Badge tone="danger">Overdue</Badge> : null}
            {task.dueAt && !overdue ? (
              <span className="text-[11px] text-foreground-subtle">
                {formatDate(task.dueAt, "d MMM HH:mm")}
              </span>
            ) : null}
            {subtasks ? (
              <span className="font-mono text-[11px] text-foreground-subtle tabular-nums">
                {subtasks.done}/{subtasks.total} sub
              </span>
            ) : null}
          </div>

          {projectName ? (
            <p className="mt-1.5 truncate text-[11px] text-foreground-muted">{projectName}</p>
          ) : null}
        </div>

        {moving ? <Loader2 className="size-4 shrink-0 animate-spin text-accent" aria-hidden /> : null}
      </div>

      <div className="mt-2.5">
        <label className="sr-only" htmlFor={`move-${task.id}`}>
          Move {task.title || "task"} to another column
        </label>
        <select
          id={`move-${task.id}`}
          value={task.status}
          disabled={moving}
          onChange={(event) => onColumnSelect(event.target.value as TaskStatus)}
          className="h-7 w-full rounded-sm border border-border bg-surface px-2 text-[11px] text-foreground-muted transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1"
        >
          {TASK_STATUSES.map((status) => (
            <option key={status} value={status}>
              {status === task.status ? `In ${COLUMN_LABELS[status]}` : `Move to ${COLUMN_LABELS[status]}`}
            </option>
          ))}
        </select>
      </div>
    </article>
  );
}
