"use client";

import { useState } from "react";
import Link from "next/link";
import { ExternalLink, Pencil, Star, Trash2 } from "lucide-react";
import { deleteResource, toggleFavorite } from "@/lib/actions/learning";
import { Badge } from "@/components/ui/status";
import { IconButton } from "@/components/ui/button";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { ResourceForm, type ResourceFormInitial } from "@/components/learning/resource-form";
import type { CategoryOption } from "@/components/categories/category-picker";
import { RESOURCE_LABELS, RESOURCE_TONES } from "@/components/learning/resource-labels";
import { formatDate, plainText, truncate } from "@/lib/utils";
import type { Resource } from "@/types/models";

export function ResourceCard({
  resource,
  ownerId,
  categories,
  files,
  categoryName,
}: {
  resource: Resource;
  ownerId: string;
  /** Pre-rendered options for the shared CategoryPicker; omit to let it self-load. */
  categories?: CategoryOption[];
  files: Array<{ id: string; name: string }>;
  categoryName: string | null;
}) {
  const { notify } = useToast();
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const initial: ResourceFormInitial = {
    title: resource.title,
    url: resource.url ?? "",
    summary: resource.summary,
    status: resource.status,
    categoryId: resource.categoryId ?? "",
    tags: resource.tags,
    favorite: resource.favorite,
    fileId: resource.fileId ?? "",
  };

  function onFavorite() {
    const data = new FormData();
    data.set("id", resource.id);
    void (async () => {
      const result = await toggleFavorite(data);
      if (result.ok) {
        notify("success", result.data.favorite ? "Added to favourites" : "Removed from favourites");
      } else {
        notify("error", result.error);
      }
    })();
  }

  async function onConfirmDelete() {
    setDeleting(true);
    const result = await deleteResource(resource.id);
    setDeleting(false);
    setConfirming(false);
    if (result.ok) notify("success", "Resource deleted", `“${truncate(resource.title, 40)}” was removed.`);
    else notify("error", result.error);
  }

  return (
    <li className="rounded-md border border-border bg-surface">
      <div className="flex flex-wrap items-start gap-4 px-4 py-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/dashboard/learning/${resource.id}`}
              className="truncate text-sm text-foreground underline-offset-2 hover:underline focus-visible:underline"
            >
              {resource.title}
            </Link>
            <Badge tone={RESOURCE_TONES[resource.status]}>{RESOURCE_LABELS[resource.status]}</Badge>
            {resource.favorite ? (
              <Badge tone="neutral">
                <Star className="size-3" aria-hidden />
                Favourite
              </Badge>
            ) : null}
          </div>

          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-foreground-muted">
            {resource.summary
              ? plainText(resource.summary, 200)
              : "No notes yet."}
          </p>

          <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-foreground-subtle">
            <span>Updated {formatDate(resource.updatedAt, "d MMM yyyy")}</span>
            {categoryName ? <span>· {categoryName}</span> : null}
            {resource.tags.length ? (
              <span className="font-mono">· {resource.tags.map((tag) => `#${tag}`).join(" ")}</span>
            ) : null}
            {resource.url ? (
              <a
                href={resource.url}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex items-center gap-1 text-accent underline-offset-2 hover:underline"
              >
                <ExternalLink className="size-3" aria-hidden />
                Open link
              </a>
            ) : null}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <IconButton
            label={resource.favorite ? "Remove from favourites" : "Add to favourites"}
            onClick={onFavorite}
            className={resource.favorite ? "text-accent" : undefined}
          >
            <Star className="size-4" aria-hidden fill={resource.favorite ? "currentColor" : "none"} />
          </IconButton>
          <IconButton label={`Edit ${resource.title}`} onClick={() => setEditing(true)}>
            <Pencil className="size-4" aria-hidden />
          </IconButton>
          <IconButton
            label={`Delete ${resource.title}`}
            onClick={() => setConfirming(true)}
            className="hover:text-danger"
          >
            <Trash2 className="size-4" aria-hidden />
          </IconButton>
        </div>
      </div>

      <Dialog
        open={editing}
        onClose={() => setEditing(false)}
        title="Edit resource"
        description={resource.title}
        size="lg"
      >
        {editing ? (
          <ResourceForm
            resourceId={resource.id}
            initial={initial}
            ownerId={ownerId}
            categories={categories}
            files={files}
            onCancel={() => setEditing(false)}
          />
        ) : null}
      </Dialog>

      <ConfirmDialog
        open={confirming}
        title="Delete this resource?"
        confirmLabel="Delete resource"
        isPending={deleting}
        onCancel={() => setConfirming(false)}
        onConfirm={onConfirmDelete}
        body={
          <>
            <p>
              “{resource.title}” is removed from the Learning Hub along with its notes, tags and stage
              dates. This cannot be undone.
            </p>
            {resource.fileId ? (
              <p className="mt-2">
                The linked vault file is not deleted — it stays in My Vault.
              </p>
            ) : null}
          </>
        }
      />
    </li>
  );
}
