"use client";

import { useTransition } from "react";
import { Archive, BookOpenCheck, GraduationCap, ListChecks } from "lucide-react";
import { advanceStatus } from "@/lib/actions/learning";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { RESOURCE_STATUSES, type ResourceStatus } from "@/types/models";
import { RESOURCE_LABELS } from "@/components/learning/resource-labels";

const ICONS: Record<ResourceStatus, typeof Archive> = {
  ToLearn: ListChecks,
  Learning: GraduationCap,
  Completed: BookOpenCheck,
  Archived: Archive,
};

/**
 * The stage a resource is in is set here and nowhere else: the server action owns
 * `startedAt`/`completedAt`, so a date can only ever be written when the stage
 * genuinely changes. The current stage is a primary button, which keeps the state
 * legible without colour alone, and every stage is reachable by keyboard.
 */
export function StatusControls({
  resourceId,
  status,
  size = "sm",
}: {
  resourceId: string;
  status: ResourceStatus;
  size?: "sm" | "md";
}) {
  const [isPending, start] = useTransition();
  const { notify } = useToast();

  function move(to: ResourceStatus) {
    if (to === status) return;
    const data = new FormData();
    data.set("id", resourceId);
    data.set("to", to);

    start(async () => {
      const result = await advanceStatus(data);
      if (result.ok) {
        notify("success", `Marked as ${RESOURCE_LABELS[result.data.status]}`);
      } else {
        notify("error", result.error);
      }
    });
  }

  return (
    <div
      role="group"
      aria-label="Learning stage"
      className="flex flex-wrap items-center gap-1.5"
    >
      {RESOURCE_STATUSES.map((stage) => {
        const Icon = ICONS[stage];
        const active = stage === status;
        return (
          <Button
            key={stage}
            size={size}
            variant={active ? "primary" : "secondary"}
            disabled={isPending || active}
            aria-current={active ? "step" : undefined}
            onClick={() => move(stage)}
          >
            <Icon className="size-3.5" aria-hidden />
            {RESOURCE_LABELS[stage]}
            {active ? <span className="sr-only">(current stage)</span> : null}
          </Button>
        );
      })}
    </div>
  );
}

/** One-step control for dense rows: only the next stage is offered. */
export function AdvanceControl({
  resourceId,
  status,
}: {
  resourceId: string;
  status: ResourceStatus;
}) {
  const [isPending, start] = useTransition();
  const { notify } = useToast();

  const index = RESOURCE_STATUSES.indexOf(status);
  const next = index < RESOURCE_STATUSES.length - 1 ? RESOURCE_STATUSES[index + 1] : null;

  function move() {
    if (!next) return;
    const data = new FormData();
    data.set("id", resourceId);
    data.set("to", next);

    start(async () => {
      const result = await advanceStatus(data);
      if (result.ok) {
        notify("success", `Marked as ${RESOURCE_LABELS[result.data.status]}`);
      } else {
        notify("error", result.error);
      }
    });
  }

  if (!next) {
    return (
      <span className="text-xs text-foreground-subtle">
        {RESOURCE_LABELS[status]} is the final stage
      </span>
    );
  }

  return (
    <Button size="sm" variant="secondary" isPending={isPending} onClick={move}>
      Advance to {RESOURCE_LABELS[next]}
    </Button>
  );
}
