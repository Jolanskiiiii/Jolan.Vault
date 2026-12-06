import { formatBytes, percent } from "@/lib/utils";
import { Card, CardBody, CardHeader } from "@/components/ui/surface";
import { ProgressBar } from "@/components/ui/status";
import { QuotaForm } from "@/components/settings/quota-form";
import { DEFAULT_QUOTA_BYTES } from "@/lib/data/settings";

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-border py-2 last:border-b-0">
      <dt className="text-xs tracking-wide text-foreground-muted uppercase">{label}</dt>
      <dd className="font-mono text-sm text-foreground tabular-nums">{value}</dd>
    </div>
  );
}

export function StoragePanel({
  quotaBytes,
  usedBytes,
  fileCount,
}: {
  quotaBytes: number;
  usedBytes: number;
  fileCount: number;
}) {
  const overBudget = usedBytes > quotaBytes;
  const unused = Math.max(0, quotaBytes - usedBytes);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title="Workspace usage"
          description="Summed from every file record in the vault, archived files included."
        />
        <CardBody className="space-y-4">
          <ProgressBar
            value={percent(usedBytes, quotaBytes)}
            label="Of the current budget"
            tone={overBudget ? "danger" : "accent"}
          />
          <dl className="space-y-0">
            <Figure label="Stored" value={formatBytes(usedBytes)} />
            <Figure label="Budget" value={formatBytes(quotaBytes)} />
            <Figure label="Remaining" value={overBudget ? "Over budget" : formatBytes(unused)} />
            <Figure label="Files counted" value={String(fileCount)} />
          </dl>

          <p className="text-xs leading-relaxed text-foreground-subtle">
            The budget is a workspace rule the app applies when a file is uploaded. It is not a
            Firebase limit: the bucket keeps its own console settings, and nothing here changes them.
            {quotaBytes === DEFAULT_QUOTA_BYTES
              ? " This workspace is still on the 10 GB default."
              : ""}
          </p>

          {overBudget ? (
            <p role="status" className="text-xs text-warning">
              Stored bytes already exceed the budget. Uploads stay blocked until it is raised or files
              are removed in My Vault.
            </p>
          ) : null}
        </CardBody>
      </Card>

      <QuotaForm quotaBytes={quotaBytes} usedBytes={usedBytes} />
    </div>
  );
}
