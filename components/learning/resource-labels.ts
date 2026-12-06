import type { BadgeTone } from "@/components/ui/status";
import { RESOURCE_STATUSES, type ResourceStatus } from "@/types/models";

/**
 * Display metadata for learning stages, in a module with no directive so both
 * Server Components and Client Components can read the same words. Status is
 * always written as text next to its colour.
 */
export const RESOURCE_LABELS: Record<ResourceStatus, string> = {
  ToLearn: "To learn",
  Learning: "Learning",
  Completed: "Completed",
  Archived: "Archived",
};

export const RESOURCE_TONES: Record<ResourceStatus, BadgeTone> = {
  ToLearn: "info",
  Learning: "accent",
  Completed: "success",
  Archived: "neutral",
};

/** The order a resource moves through: ToLearn → Learning → Completed → Archived. */
export const RESOURCE_ORDER: ResourceStatus[] = [...RESOURCE_STATUSES];

export const RESOURCE_HINTS: Record<ResourceStatus, string> = {
  ToLearn: "Saved for later, not started.",
  Learning: "Open now — the start date is stamped on entry.",
  Completed: "Finished — the completion date is stamped on entry.",
  Archived: "Set aside. Nothing is recorded when a resource lands here.",
};
