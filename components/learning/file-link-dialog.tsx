"use client";

import { useTransition, useState } from "react";
import Link from "next/link";
import { Paperclip } from "lucide-react";
import { linkFile } from "@/lib/actions/learning";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form";
import { Dialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";

/**
 * Links a resource to a file that already lives in My Vault. The vault record is
 * never copied or modified: this writes a single id onto the resource, and an
 * empty choice removes it.
 */
export function FileLinkDialog({
  resourceId,
  files,
  currentFileId,
}: {
  resourceId: string;
  files: Array<{ id: string; name: string; sizeLabel: string }>;
  currentFileId: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(currentFileId ?? "");
  const [isPending, start] = useTransition();
  const { notify } = useToast();
  const formId = `jv-file-link-${resourceId}`;

  function submit() {
    const data = new FormData();
    data.set("id", resourceId);
    data.set("fileId", value);

    start(async () => {
      const result = await linkFile(data);
      if (!result.ok) {
        notify("error", result.error);
        return;
      }
      notify(
        "success",
        result.data.fileId ? "File linked" : "File link removed",
        result.data.fileId
          ? files.find((file) => file.id === result.data.fileId)?.name
          : undefined,
      );
      setOpen(false);
    });
  }

  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
        <Paperclip className="size-3.5" aria-hidden />
        {currentFileId ? "Change linked file" : "Link a vault file"}
      </Button>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Linked vault file"
        description="Pick one file from My Vault to keep with this resource."
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={isPending}>
              Cancel
            </Button>
            <Button type="submit" form={formId} isPending={isPending}>
              Save link
            </Button>
          </>
        }
      >
        {open ? (
          <form
            id={formId}
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              submit();
            }}
          >
            <Select
              label="File"
              options={[
                { value: "", label: "No linked file" },
                ...files.map((file) => ({
                  value: file.id,
                  label: `${file.name} · ${file.sizeLabel}`,
                })),
              ]}
              value={value}
              onChange={(event) => setValue(event.target.value)}
              disabled={files.length === 0}
              hint={
                files.length === 0
                  ? "Nothing to link yet — upload a file to My Vault first."
                  : "The file stays in My Vault; this only points at it."
              }
            />
            <p className="text-xs text-foreground-subtle">
              <Link
                href="/dashboard/vault"
                className="text-accent underline underline-offset-2"
              >
                Open My Vault
              </Link>{" "}
              to upload or rename files.
            </p>
          </form>
        ) : null}
      </Dialog>
    </>
  );
}
