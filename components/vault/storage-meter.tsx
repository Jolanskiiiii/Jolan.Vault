import { AlertTriangle } from "lucide-react";
import type { StorageUsage } from "@/lib/data/vault";
import { ProgressBar } from "@/components/ui/status";
import { cn, formatBytes } from "@/lib/utils";

/**
 * Quota read-out for the vault. `usedBytes` is a Firestore aggregate over active
 * files, so the numbers here match what `createFileRecord` enforces on write.
 */
export function StorageMeter({ usage, className }: { usage: StorageUsage; className?: string }) {
  const tone = usage.overQuota ? "danger" : usage.percentUsed >= 85 ? "warning" : "accent";
  const percentLabel = Math.round(usage.percentUsed);

  return (
    <section
      aria-labelledby="jv-storage-heading"
      className={cn("mt-6 rounded-md border border-border bg-surface px-4 py-4", className)}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="jv-storage-heading" className="eyebrow">
          Storage
        </h2>
        <p className="font-mono text-xs tabular-nums text-foreground-muted">
          {formatBytes(usage.usedBytes)} of {formatBytes(usage.quotaBytes)} · {percentLabel}%
        </p>
      </div>

      <ProgressBar className="mt-3" value={usage.percentUsed} label="Active files" tone={tone} />

      <p className="mt-3 text-xs leading-relaxed text-foreground-subtle">
        {usage.fileCount} active file{usage.fileCount === 1 ? "" : "s"} ·{" "}
        {usage.overQuota
          ? `${formatBytes(Math.abs(usage.freeBytes))} over quota — delete something before uploading`
          : `${formatBytes(usage.freeBytes)} free`}
        {usage.archivedBytes > 0
          ? ` · ${formatBytes(usage.archivedBytes)} archived, still in the bucket`
          : ""}
      </p>

      {usage.overQuota ? (
        <p className="mt-3 flex items-start gap-2 text-xs text-danger">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          Uploads are blocked until active storage drops back under the quota. Archiving does not free space.
        </p>
      ) : null}
    </section>
  );
}
