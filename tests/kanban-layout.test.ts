import { describe, expect, it } from "vitest";
import { layoutWithMove, type KanbanColumnData } from "@/components/tasks/kanban";
import type { Task, TaskStatus } from "@/types/models";

function task(id: string, status: TaskStatus): Task {
  return { id, title: id, status, priority: "Medium" } as Task;
}

function board(): KanbanColumnData[] {
  return [
    {
      status: "Backlog",
      label: "Backlog",
      tasks: [task("a", "Backlog"), task("b", "Backlog")],
    },
    { status: "InProgress", label: "In progress", tasks: [task("c", "InProgress")] },
    { status: "Completed", label: "Done", tasks: [] },
  ];
}

const tasksOf = (columns: KanbanColumnData[], status: TaskStatus): string[] =>
  (columns.find((column) => column.status === status)?.tasks ?? []).map((entry) => entry.id);

describe("layoutWithMove", () => {
  it("moves a card into another column and out of the old one", () => {
    const next = layoutWithMove(board(), task("a", "Backlog"), "InProgress", 1);
    expect(tasksOf(next, "Backlog")).toEqual(["b"]);
    expect(tasksOf(next, "InProgress")).toEqual(["c", "a"]);
  });

  it("rewrites the moved task's status so the badge matches its column", () => {
    const next = layoutWithMove(board(), task("a", "Backlog"), "Completed", 0);
    expect(next.find((column) => column.status === "Completed")?.tasks[0]?.status).toBe("Completed");
  });

  it("reorders inside a column without duplicating the card", () => {
    const next = layoutWithMove(board(), task("a", "Backlog"), "Backlog", 1);
    expect(tasksOf(next, "Backlog")).toEqual(["b", "a"]);
    expect(next.flatMap((column) => column.tasks).filter((entry) => entry.id === "a")).toHaveLength(1);
  });

  it("clamps an index past the end and a negative index", () => {
    expect(tasksOf(layoutWithMove(board(), task("a", "Backlog"), "InProgress", 99), "InProgress")).toEqual([
      "c",
      "a",
    ]);
    expect(tasksOf(layoutWithMove(board(), task("a", "Backlog"), "InProgress", -5), "InProgress")).toEqual([
      "a",
      "c",
    ]);
  });

  it("leaves every other column alone and never mutates the source", () => {
    const source = board();
    const next = layoutWithMove(source, task("c", "InProgress"), "Completed", 0);
    expect(tasksOf(next, "Backlog")).toEqual(["a", "b"]);
    expect(tasksOf(source, "Completed")).toEqual([]);
    expect(tasksOf(source, "InProgress")).toEqual(["c"]);
  });

  it("adds a task the board has never seen", () => {
    const next = layoutWithMove(board(), task("z", "Backlog"), "Completed", 0);
    expect(tasksOf(next, "Completed")).toEqual(["z"]);
    expect(next.flatMap((column) => column.tasks)).toHaveLength(4);
  });
});
