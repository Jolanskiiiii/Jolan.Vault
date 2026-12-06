"use client";

import type { Route } from "next";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, RotateCcw, Trash2 } from "lucide-react";
import { Button, IconButton } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { completeTask, deleteTask, reopenTask } from "@/lib/actions/tasks";
import { cn } from "@/lib/utils";
import type { TaskStatus } from "@/types/models";

type Result = { ok: boolean; error?: string; data?: { deletedSubtasks?: number } };

/**
 * Complete and reopen are one control, so the card that says "done" is the same
 * one that can undo it. `completedAt` is stamped and cleared by the action, never
 * by this component.
 */
export function ToggleCompleteButton({
  taskId,
  completed,
  label,
  reopenTo = "ToDo",
  compact = false,
}: {
  taskId: string;
  completed: boolean;
  label: string;
  reopenTo?: TaskStatus;
  compact?: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  const { notify } = useToast();

  function run() {
    const formData = new FormData();
    formData.set("taskId", taskId);
    if (!completed) formData.set("status", reopenTo);

    startTransition(async () => {
      const result = (completed ? await reopenTask(formData) : await completeTask(formData)) as Result;
      if (!result?.ok) {
        notify("error", completed ? "Still open" : "Not completed", result?.error ?? "That change could not be saved.");
        return;
      }
      notify("success", completed ? "Task reopened" : "Task completed", label);
    });
  }

  if (compact) {
    return (
      <IconButton
        label={completed ? `Reopen ${label}` : `Complete ${label}`}
        onClick={run}
        disabled={isPending}
        aria-busy={isPending || undefined}
      >
        {completed ? <RotateCcw className="size-4" /> : <Check className="size-4" />}
      </IconButton>
    );
  }

  return (
    <Button variant={completed ? "secondary" : "primary"} onClick={run} isPending={isPending}>
      {completed ? <RotateCcw className="size-4" /> : <Check className="size-4" />}
      {completed ? "Reopen" : "Mark complete"}
    </Button>
  );
}

/**
 * Subtasks go with their parent, so the confirmation says how many there are
 * before anything is destroyed.
 */
export function DeleteTaskButton({
  taskId,
  title,
  subtaskCount = 0,
  redirectTo,
  variant = "ghost",
}: {
  taskId: string;
  title: string;
  subtaskCount?: number;
  redirectTo?: string;
  variant?: "ghost" | "danger" | "secondary";
}) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  const { notify } = useToast();

  function confirm() {
    const formData = new FormData();
    formData.set("taskId", taskId);

    startTransition(async () => {
      const result = await deleteTask(formData);

      if (!result?.ok) {
        notify("error", "Nothing was deleted", result?.error ?? "The task could not be deleted.");
        setOpen(false);
        return;
      }

      setOpen(false);
      const extra = (result.data?.deletedSubtasks ?? 0) + subtaskCount;
      notify(
        "success",
        "Task deleted",
        extra ? `${title} and ${extra} subtask${extra === 1 ? "" : "s"} were removed.` : title,
      );
      if (redirectTo) router.push(redirectTo as Route);
    });
  }

  return (
    <>
      <Button
        variant={variant}
        onClick={() => setOpen(true)}
        className={cn(variant === "ghost" && "text-foreground-muted hover:text-danger")}
      >
        <Trash2 className="size-4" />
        Delete
      </Button>

      <ConfirmDialog
        open={open}
        isPending={isPending}
        title="Delete this task?"
        confirmLabel={isPending ? "Deleting" : "Delete task"}
        onCancel={() => setOpen(false)}
        onConfirm={confirm}
        body={
          <>
            <p>
              <span className="text-foreground">{title}</span> will be removed permanently. This cannot
              be undone.
            </p>
            {subtaskCount ? (
              <p className="mt-2">
                Its {subtaskCount} subtask{subtaskCount === 1 ? "" : "s"} go with it. Files and notes
                stay in the vault.
              </p>
            ) : (
              <p className="mt-2">Files and notes it links to stay in the vault.</p>
            )}
          </>
        }
      />
    </>
  );
}
