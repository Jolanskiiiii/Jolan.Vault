"use client";

import type { Route } from "next";
import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { deleteProject } from "@/lib/actions/projects";

/**
 * The confirmation states the real consequence, including how many tasks go with
 * the project, because `deleteProject` cascades: a task written to move this
 * project forward has no home once the project is gone. Notes and files are left
 * alone, and that is said out loud rather than glossed over.
 */
export function DeleteProjectDialog({
  projectId,
  projectTitle,
  taskCount,
  subtaskCount,
  redirectTo = "/dashboard/projects",
}: {
  projectId: string;
  projectTitle: string;
  taskCount: number;
  subtaskCount?: number;
  redirectTo?: string;
}) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  const { notify } = useToast();

  function confirm() {
    const formData = new FormData();
    formData.set("projectId", projectId);

    startTransition(async () => {
      const result = await deleteProject(formData);

      if (!result?.ok) {
        notify("error", "Nothing was deleted", result?.error ?? "The project could not be deleted.");
        setOpen(false);
        return;
      }

      const deleted = result.data?.deletedTasks ?? 0;
      notify(
        "success",
        "Project deleted",
        deleted ? `${projectTitle} and ${deleted} task${deleted === 1 ? "" : "s"} were removed.` : projectTitle,
      );
      setOpen(false);
      router.push(redirectTo as Route);
    });
  }

  const taskLine =
    taskCount === 0
      ? "It has no tasks, so nothing else is touched."
      : `${taskCount} linked task${taskCount === 1 ? "" : "s"} will be deleted with it${
          subtaskCount ? `, including ${subtaskCount} subtask${subtaskCount === 1 ? "" : "s"}` : ""
        }.`;

  return (
    <>
      <Button variant="ghost" onClick={() => setOpen(true)}>
        <Trash2 className="size-4" />
        Delete
      </Button>

      <ConfirmDialog
        open={open}
        isPending={isPending}
        title="Delete this project?"
        confirmLabel={isPending ? "Deleting" : "Delete project"}
        onCancel={() => setOpen(false)}
        onConfirm={confirm}
        body={
          <>
            <p>
              <span className="text-foreground">{projectTitle}</span> will be removed permanently. This
              cannot be undone.
            </p>
            <p className="mt-2">{taskLine}</p>
            <p className="mt-2">
              Notes and files in the vault stay where they are; only the links stored on these tasks
              disappear with them.
            </p>
          </>
        }
      />
    </>
  );
}
