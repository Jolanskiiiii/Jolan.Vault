"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Trash2 } from "lucide-react";
import { deleteResource } from "@/lib/actions/learning";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { ResourceForm, type ResourceFormInitial } from "@/components/learning/resource-form";
import type { CategoryOption } from "@/components/categories/category-picker";
import { truncate } from "@/lib/utils";

/**
 * The two controls that change a resource without changing its stage: edit and
 * delete. Deleting states the real consequence — the notes, tags and stage dates go
 * with the document, the linked vault file does not.
 */
export function ResourceEditButton({
  resourceId,
  ownerId,
  title,
  initial,
  categories,
  files,
}: {
  resourceId: string;
  ownerId: string;
  title: string;
  initial: ResourceFormInitial;
  /** Pre-rendered options for the shared CategoryPicker; omit to let it self-load. */
  categories?: CategoryOption[];
  files: Array<{ id: string; name: string }>;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
        <Pencil className="size-3.5" aria-hidden />
        Edit
      </Button>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Edit resource"
        description={truncate(title, 70)}
        size="lg"
      >
        {open ? (
          <ResourceForm
            resourceId={resourceId}
            initial={initial}
            ownerId={ownerId}
            categories={categories}
            files={files}
            onCancel={() => setOpen(false)}
          />
        ) : null}
      </Dialog>
    </>
  );
}

export function ResourceDeleteButton({
  resourceId,
  title,
  hasLinkedFile,
}: {
  resourceId: string;
  title: string;
  hasLinkedFile: boolean;
}) {
  const router = useRouter();
  const { notify } = useToast();
  const [open, setOpen] = useState(false);
  const [isPending, setIsPending] = useState(false);

  async function confirm() {
    setIsPending(true);
    const result = await deleteResource(resourceId);
    setIsPending(false);
    if (!result.ok) {
      notify("error", result.error);
      return;
    }
    notify("success", "Resource deleted", `“${truncate(title, 40)}” was removed.`);
    router.push("/dashboard/learning");
  }

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setOpen(true)}
        className="text-foreground-muted hover:text-danger"
      >
        <Trash2 className="size-3.5" aria-hidden />
        Delete
      </Button>

      <ConfirmDialog
        open={open}
        title="Delete this resource?"
        confirmLabel="Delete resource"
        isPending={isPending}
        onCancel={() => setOpen(false)}
        onConfirm={confirm}
        body={
          <>
            <p>
              “{title}” is permanently removed from the Learning Hub, together with its notes, tags and
              stage dates. This cannot be undone.
            </p>
            {hasLinkedFile ? (
              <p className="mt-2">
                The linked file itself is not touched —{" "}
                <Link href="/dashboard/vault" className="text-accent underline underline-offset-2">
                  it stays in My Vault
                </Link>
                .
              </p>
            ) : null}
          </>
        }
      />
    </>
  );
}
