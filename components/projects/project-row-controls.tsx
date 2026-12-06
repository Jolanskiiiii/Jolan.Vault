"use client";

import { useTransition } from "react";
import { setFeatured, setPublished, setStatus } from "@/lib/actions/projects";
import { Checkbox } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { PROJECT_STATUSES, type ProjectStatus } from "@/types/models";

type Result = { ok: boolean; error?: string };

const STATUS_LABELS: Record<ProjectStatus, string> = {
  Planning: "Planning",
  Active: "Active",
  OnHold: "On hold",
  Completed: "Completed",
  Archived: "Archived",
};

/**
 * Row-level publishing controls. There is deliberately no local copy of the
 * state: the boxes are driven by the record, so a refused write cannot leave a
 * tick on screen that the database does not have. The action re-renders the
 * route on success, which is what flips the box.
 */
export function PublishToggles({
  projectId,
  published,
  featured,
}: {
  projectId: string;
  published: boolean;
  featured: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  const { notify } = useToast();

  function run(action: (formData: FormData) => Promise<Result>, value: boolean, label: string) {
    const formData = new FormData();
    formData.set("projectId", projectId);
    formData.set("value", String(value));

    startTransition(async () => {
      const result = await action(formData);
      if (!result?.ok) {
        notify("error", `${label} unchanged`, result?.error ?? "That change could not be saved.");
      }
    });
  }

  return (
    <div className="flex items-center gap-4">
      <Checkbox
        label="Portfolio"
        checked={published}
        disabled={isPending}
        onChange={(event) => run(setPublished, event.target.checked, "Publishing")}
      />
      <Checkbox
        label="Featured"
        checked={featured}
        disabled={isPending || !published}
        title={!published ? "Publish to the portfolio first" : undefined}
        onChange={(event) => run(setFeatured, event.target.checked, "Featuring")}
      />
    </div>
  );
}

export function StatusPicker({
  projectId,
  status,
}: {
  projectId: string;
  status: ProjectStatus;
}) {
  const [isPending, startTransition] = useTransition();
  const { notify } = useToast();

  function onChange(next: string) {
    const formData = new FormData();
    formData.set("projectId", projectId);
    formData.set("status", next);

    startTransition(async () => {
      const result = await setStatus(formData);
      if (!result?.ok) {
        notify("error", "Status unchanged", result?.error ?? "That change could not be saved.");
      }
    });
  }

  return (
    <select
      aria-label="Project status"
      value={status}
      disabled={isPending}
      onChange={(event) => onChange(event.target.value)}
      aria-busy={isPending || undefined}
      className="h-8 rounded-sm border border-border bg-surface px-2 text-xs text-foreground-muted transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1"
    >
      {PROJECT_STATUSES.map((option) => (
        <option key={option} value={option}>
          {STATUS_LABELS[option]}
        </option>
      ))}
    </select>
  );
}
