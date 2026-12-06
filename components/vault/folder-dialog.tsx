"use client";

import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { createFolder, renameFolder } from "@/lib/actions/vault";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import type { FieldErrors } from "@/lib/actions/kit";

type FolderForm = { name: string; description: string };

/**
 * One dialog for creating and renaming. The limits mirror `folderInputSchema` in
 * `lib/validation/entities.ts` for typing comfort only; the Server Action parses
 * again and is the only thing that decides what reaches Firestore.
 */
export function FolderDialog({
  open,
  mode,
  folder,
  parentId,
  parentName,
  onClose,
}: {
  open: boolean;
  mode: "create" | "rename";
  folder?: { id: string; name: string; description: string } | null;
  parentId: string | null;
  parentName: string | null;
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
  } = useForm<FolderForm>({ defaultValues: { name: "", description: "" } });

  useEffect(() => {
    if (!open) return;
    reset({ name: folder?.name ?? "", description: folder?.description ?? "" });
    // `showModal()` focuses the header close button, so the first field is pulled
    // back into focus for a keyboard-only owner.
    const timer = window.setTimeout(() => setFocus("name"), 60);
    return () => window.clearTimeout(timer);
  }, [open, folder, reset, setFocus]);

  function applyFieldErrors(fieldErrors?: FieldErrors) {
    if (!fieldErrors) return;
    for (const [key, messages] of Object.entries(fieldErrors)) {
      if (key === "name" || key === "description") setError(key, { message: messages[0] });
    }
  }

  async function submit(values: FolderForm) {
    const result =
      mode === "create"
        ? await createFolder({ name: values.name, parentId, description: values.description })
        : await renameFolder({
            folderId: folder?.id ?? "",
            name: values.name,
            description: values.description,
          });

    if (!result.ok) {
      applyFieldErrors(result.fieldErrors);
      notify(
        "error",
        mode === "create" ? "Folder was not created" : "Folder was not renamed",
        result.error,
      );
      return;
    }

    notify(
      "success",
      mode === "create" ? `Created “${result.data.name}”` : "Folder renamed",
      mode === "create" && parentName ? `Inside ${parentName}` : undefined,
    );
    onClose();
  }

  return (
    <Dialog
      open={open}
      onClose={isSubmitting ? () => undefined : onClose}
      title={mode === "create" ? "New folder" : "Rename folder"}
      description={
        mode === "create"
          ? parentName
            ? `Created inside ${parentName}.`
            : "Created at the vault root."
          : folder?.name
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" form="jv-folder-form" isPending={isSubmitting}>
            {mode === "create" ? "Create folder" : "Save"}
          </Button>
        </>
      }
    >
      <form id="jv-folder-form" onSubmit={handleSubmit(submit)} className="space-y-4">
        <Input
          label="Folder name"
          required
          maxLength={80}
          autoComplete="off"
          placeholder="Client work"
          error={errors.name?.message}
          {...register("name", {
            required: "Folder name is required",
            maxLength: { value: 80, message: "Folder name is too long" },
          })}
        />
        <Textarea
          label="Description"
          rows={3}
          maxLength={500}
          hint="Optional. Shown on the folder card."
          error={errors.description?.message}
          {...register("description", { maxLength: { value: 500, message: "Keep it under 500 characters" } })}
        />
        <input type="submit" className="hidden" tabIndex={-1} aria-hidden />
      </form>
    </Dialog>
  );
}
