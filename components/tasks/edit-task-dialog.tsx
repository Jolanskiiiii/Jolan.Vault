"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { TaskForm } from "@/components/tasks/task-form";
import { updateTask } from "@/lib/actions/tasks";
import type { Task } from "@/types/models";

/**
 * The detail page edits in place, using the same form as the create page, so the
 * two cannot drift apart on validation or on how the due date is interpreted.
 */
export function EditTaskDialog({
  task,
  projectOptions = [],
  parentOptions = [],
  tagSuggestions = [],
}: {
  task: Task;
  projectOptions?: Array<{ id: string; title: string; status?: string }>;
  parentOptions?: Array<{ id: string; title: string; context?: string }>;
  tagSuggestions?: string[];
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        <Pencil className="size-4" />
        Edit
      </Button>

      <Dialog open={open} onClose={() => setOpen(false)} title="Edit task" description={task.title} size="lg">
        <TaskForm
          action={updateTask}
          values={{ ...task, taskId: task.id }}
          projectOptions={projectOptions}
          parentOptions={parentOptions}
          tagSuggestions={tagSuggestions}
          submitLabel="Save changes"
          onDone={() => setOpen(false)}
          onCancel={() => setOpen(false)}
        />
      </Dialog>
    </>
  );
}
