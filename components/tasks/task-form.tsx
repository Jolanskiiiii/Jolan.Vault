"use client";

import type { Route } from "next";
import { useState, useTransition } from "react";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { Loader2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/form";
import { ErrorState } from "@/components/ui/status";
import { useToast } from "@/components/ui/toast";
import { TagInput } from "@/components/tasks/tag-input";
import { formatDate, zonedTimeToIso } from "@/lib/utils";
import {
  TASK_PRIORITIES,
  TASK_STATUSES,
  type TaskStatus,
} from "@/types/models";
import { taskInputSchema, type TaskInput } from "@/lib/validation/entities";

export type TaskFormResult = {
  ok: boolean;
  error?: string;
  fieldErrors?: Record<string, string[]>;
  data?: { id?: string; status?: TaskStatus };
};

const STATUS_LABELS: Record<TaskStatus, string> = {
  Backlog: "Backlog",
  ToDo: "To do",
  InProgress: "In progress",
  Review: "Review",
  Completed: "Completed",
};

const STATUS_OPTIONS = TASK_STATUSES.map((status) => ({
  value: status,
  label: STATUS_LABELS[status],
}));

const PRIORITY_OPTIONS = TASK_PRIORITIES.map((priority) => ({
  value: priority,
  label: priority,
}));

const PRIORITY_HINT =
  "Critical puts the task first when the list is sorted by priority.";

const WALL_CLOCK_PATTERN = "yyyy-MM-dd'T'HH:mm";

function toWallClock(iso: string | null | undefined): string {
  if (!iso) return "";
  const formatted = formatDate(iso, WALL_CLOCK_PATTERN);
  return formatted === "—" ? "" : formatted;
}

/**
 * The due field is stored as a UTC instant (`isoInstant` in the schema), but an
 * owner thinks in Manila wall-clock. So the input keeps a local string and the
 * form keeps the converted instant — the two are written together on every
 * change, which is also what makes "due at 9am" mean 9am here.
 */
export function TaskForm({
  action,
  values,
  projectOptions = [],
  parentOptions = [],
  tagSuggestions = [],
  submitLabel = "Save task",
  redirectTo,
  onDone,
  onCancel,
}: {
  action: (formData: FormData) => Promise<TaskFormResult>;
  values?: Partial<TaskInput> & { taskId?: string; dueAt?: string | null };
  projectOptions?: Array<{ id: string; title: string; status?: string }>;
  parentOptions?: Array<{ id: string; title: string; context?: string }>;
  tagSuggestions?: string[];
  submitLabel?: string;
  /** Route to go to after a save; `{id}` becomes the saved task id. */
  redirectTo?: string;
  onDone?: (result: TaskFormResult) => void;
  onCancel?: () => void;
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  const { notify } = useToast();
  const [dueLocal, setDueLocal] = useState(toWallClock(values?.dueAt));

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<TaskInput>({
    resolver: zodResolver(taskInputSchema) as Resolver<TaskInput>,
    defaultValues: {
      projectId: values?.projectId ?? "",
      parentTaskId: values?.parentTaskId ?? "",
      title: values?.title ?? "",
      description: values?.description ?? "",
      status: values?.status ?? "ToDo",
      priority: values?.priority ?? "Medium",
      dueAt: values?.dueAt ?? undefined,
      tags: values?.tags ?? [],
      fileIds: values?.fileIds ?? [],
      noteIds: values?.noteIds ?? [],
      sortOrder: values?.sortOrder ?? 0,
    },
    mode: "onBlur",
  });

  const tags = watch("tags") ?? [];
  const status = watch("status");
  const busy = isPending || isSubmitting;

  function onDueChange(next: string) {
    setDueLocal(next);
    if (!next) {
      setValue("dueAt", undefined, { shouldValidate: true });
      return;
    }
    setValue("dueAt", zonedTimeToIso(next.slice(0, 10), next.slice(11, 16)), {
      shouldValidate: true,
    });
  }

  function submit(input: TaskInput) {
    setServerError(null);
    const formData = new FormData();
    if (values?.taskId) formData.set("taskId", values.taskId);

    formData.set("title", input.title);
    formData.set("description", input.description);
    formData.set("status", input.status);
    formData.set("priority", input.priority);
    formData.set("projectId", input.projectId ?? "");
    formData.set("parentTaskId", input.parentTaskId ?? "");
    if (input.dueAt) formData.set("dueAt", input.dueAt);
    for (const tag of input.tags) formData.append("tags", tag);
    for (const fileId of input.fileIds) formData.append("fileIds", fileId);
    for (const noteId of input.noteIds) formData.append("noteIds", noteId);
    // Position is the board's business: unless a caller deliberately supplies
    // one, the action puts the new task at the end of its column.
    if (values?.sortOrder !== undefined) formData.set("sortOrder", String(input.sortOrder));

    startTransition(async () => {
      let result: TaskFormResult;
      try {
        result = (await action(formData)) as TaskFormResult;
      } catch (error) {
        console.error("[task-form]", error);
        setServerError("The save could not be completed. Check your connection and try again.");
        return;
      }

      if (!result?.ok) {
        for (const [field, messages] of Object.entries(result?.fieldErrors ?? {})) {
          setError(field as keyof TaskInput, { type: "server", message: messages[0] ?? "Check this field." });
        }
        setServerError(result?.error ?? "Some fields need attention.");
        return;
      }

      notify("success", values?.taskId ? "Task saved" : "Task created", input.title);
      if (redirectTo && result?.data?.id)
        router.push(redirectTo.replace("{id}", result.data.id) as Route);
      onDone?.(result);
    });
  }

  return (
    <form onSubmit={handleSubmit(submit)} className="flex flex-col gap-5" noValidate>
      {serverError ? <ErrorState message={serverError} /> : null}

      <Input label="Title" required error={errors.title?.message} autoComplete="off" {...register("title")} />

      <Textarea
        label="Description"
        rows={4}
        error={errors.description?.message}
        hint="Plain text. Long-form thinking belongs in a note and gets linked from the task."
        {...register("description")}
      />

      <div className="grid gap-5 sm:grid-cols-2">
        <Select
          label="Status"
          options={STATUS_OPTIONS}
          error={errors.status?.message}
          hint={
            status === "Completed"
              ? "Moving here stamps the completion time."
              : "Completing a task stamps its finish time automatically."
          }
          {...register("status")}
        />
        <Select
          label="Priority"
          options={PRIORITY_OPTIONS}
          error={errors.priority?.message}
          hint={PRIORITY_HINT}
          {...register("priority")}
        />
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Select
          label="Project"
          options={[
            { value: "", label: "No project" },
            ...projectOptions.map((project) => ({
              value: project.id,
              label: project.status ? `${project.title} · ${project.status}` : project.title,
            })),
          ]}
          error={errors.projectId?.message}
          hint="Unassigned tasks still count toward the open total."
          {...register("projectId")}
        />
        <Input
          label="Due"
          type="datetime-local"
          value={dueLocal}
          onChange={(event) => onDueChange(event.target.value)}
          error={errors.dueAt?.message}
          hint="Read as your time (Asia/Manila) and stored as an instant."
        />
      </div>

      {parentOptions.length ? (
        <Select
          label="Parent task"
          options={[
            { value: "", label: "None — this is a top-level task" },
            ...parentOptions.map((parent) => ({
              value: parent.id,
              label: parent.context ? `${parent.title} · ${parent.context}` : parent.title,
            })),
          ]}
          error={errors.parentTaskId?.message}
          hint="A subtask inherits nothing; it is simply listed under its parent."
          {...register("parentTaskId")}
        />
      ) : null}

      <TagInput
        id="task-tags"
        label="Tags"
        value={tags}
        suggestions={tagSuggestions}
        error={errors.tags?.message}
        hint="Lowercase, comma or Enter to add."
        onChange={(next) => setValue("tags", next, { shouldValidate: true })}
      />

      <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
        {onCancel ? (
          <Button variant="secondary" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
        ) : null}
        <Button type="submit" isPending={busy}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
          {busy ? "Saving" : submitLabel}
        </Button>
      </div>
    </form>
  );
}
