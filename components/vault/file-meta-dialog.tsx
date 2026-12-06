"use client";

import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { updateFileMeta } from "@/lib/actions/vault";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { formatBytes } from "@/lib/utils";
import type { VaultFileItem } from "@/lib/data/vault";

type MetaForm = { name: string; description: string; tags: string };

/**
 * Renames, describes and re-tags a file. The stored object keeps the name it was
 * uploaded under, so none of this can invalidate a link. `lib/actions/vault.ts`
 * re-parses every field against `fileInputSchema`.
 */
export function FileMetaDialog({
  open,
  file,
  onClose,
}: {
  open: boolean;
  file: VaultFileItem | null;
  onClose: () => void;
}) {
  const { notify } = useToast();
  const {
    register,
    handleSubmit,
    reset,
    setFocus,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<MetaForm>({ defaultValues: { name: "", description: "", tags: "" } });

  useEffect(() => {
    if (!open || !file) return;
    reset({
      name: file.name,
      description: file.description ?? "",
      tags: (file.tags ?? []).join(", "),
    });
    const timer = window.setTimeout(() => setFocus("name"), 60);
    return () => window.clearTimeout(timer);
  }, [open, file, reset, setFocus]);

  async function submit(values: MetaForm) {
    if (!file) return;

    const result = await updateFileMeta({
      fileId: file.id,
      name: values.name,
      description: values.description,
      // Sent as a list so an empty field means "no tags" rather than one blank tag.
      tags: values.tags
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
    });

    if (!result.ok) {
      if (result.fieldErrors) {
        for (const [key, messages] of Object.entries(result.fieldErrors)) {
          if (key === "name" || key === "description" || key === "tags") {
            setError(key as keyof MetaForm, { message: messages[0] });
          }
        }
      }
      notify("error", "Changes were not saved", result.error);
      return;
    }

    notify("success", "File updated", result.data.name);
    onClose();
  }

  return (
    <Dialog
      open={open}
      onClose={isSubmitting ? () => undefined : onClose}
      title="Rename and describe"
      description={file ? `${formatBytes(file.sizeBytes)} · ${file.contentType}` : undefined}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" form="jv-file-meta-form" isPending={isSubmitting}>
            Save changes
          </Button>
        </>
      }
    >
      <form id="jv-file-meta-form" onSubmit={handleSubmit(submit)} className="space-y-4">
        <Input
          label="Display name"
          required
          maxLength={200}
          autoComplete="off"
          hint="The stored object keeps its upload name; this only changes what the vault shows."
          error={errors.name?.message}
          {...register("name", {
            required: "File name is required",
            maxLength: { value: 200, message: "File name is too long" },
          })}
        />
        <Textarea
          label="Description"
          rows={4}
          maxLength={1000}
          placeholder="What this file is and why it is kept"
          error={errors.description?.message}
          {...register("description", {
            maxLength: { value: 1000, message: "Keep it under 1000 characters" },
          })}
        />
        <Input
          label="Tags"
          maxLength={200}
          placeholder="contract, signed, 2026"
          hint="Comma separated. Lowercased and de-duplicated on save."
          error={errors.tags?.message}
          {...register("tags")}
        />
        <input type="submit" className="hidden" tabIndex={-1} aria-hidden />
      </form>
    </Dialog>
  );
}
