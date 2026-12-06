"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { Card, CardBody, CardFooter, CardHeader } from "@/components/ui/surface";
import { Badge } from "@/components/ui/status";
import { useToast } from "@/components/ui/toast";
import { applyFieldErrors, valuesToFormData } from "@/components/settings/form-utils";
import { quotaInputSchema } from "@/components/settings/schemas";
import { formatBytes, toNumber } from "@/lib/utils";
import { saveQuota } from "@/lib/actions/settings";

const GIGABYTE = 1024 ** 3;
const PRESETS = [10, 25, 50, 100];

export function QuotaForm({
  quotaBytes,
  usedBytes,
}: {
  quotaBytes: number;
  usedBytes: number;
}) {
  const { notify } = useToast();
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm({
    resolver: zodResolver(quotaInputSchema),
    defaultValues: { storageQuotaBytes: quotaBytes },
  });

  const next = toNumber(watch("storageQuotaBytes"), 0);
  const underUse = next > 0 && next < usedBytes;

  async function onSubmit(values: { storageQuotaBytes: number }) {
    const result = await saveQuota(valuesToFormData({ storageQuotaBytes: values.storageQuotaBytes }));
    if (!result.ok) {
      applyFieldErrors(result.fieldErrors, setError);
      notify("error", "Budget not saved", result.error);
      return;
    }
    notify("success", "Storage budget updated", formatBytes(values.storageQuotaBytes));
  }

  return (
    <Card>
      <CardHeader
        title="Set the budget"
        description="Between 1 MB and 1 TB, stored in bytes."
      />
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <CardBody className="space-y-4">
          <Input
            label="Storage budget (bytes)"
            type="number"
            inputMode="numeric"
            min={1024 * 1024}
            step={1024 * 1024}
            hint={next ? `Currently set to ${formatBytes(next)}` : "Enter a number of bytes."}
            error={errors.storageQuotaBytes?.message}
            {...register("storageQuotaBytes", { valueAsNumber: true })}
          />

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-foreground-muted">Quick set:</span>
            {PRESETS.map((gigabytes) => (
              <Button
                key={gigabytes}
                variant="secondary"
                size="sm"
                onClick={() =>
                  setValue("storageQuotaBytes", gigabytes * GIGABYTE, {
                    shouldDirty: true,
                    shouldValidate: true,
                  })
                }
              >
                {gigabytes} GB
              </Button>
            ))}
          </div>

          {underUse ? (
            <Badge tone="warning">
              {formatBytes(usedBytes)} is already stored — uploads will be refused until this is
              raised.
            </Badge>
          ) : null}

          <p className="text-xs leading-relaxed text-foreground-subtle">
            This number is checked by the app when a file is uploaded. Firebase Storage does not read
            it, so bucket-level billing and retention rules still apply.
          </p>
        </CardBody>
        <CardFooter>
          <Button type="submit" isPending={isSubmitting} disabled={!isDirty && !isSubmitting}>
            <Save className="size-4" />
            Save budget
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
