"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import {
  createCategory,
  deleteCategory,
  loadCategories,
  renameCategory,
  reorderCategory,
} from "@/lib/actions/categories";
import { Button, IconButton } from "@/components/ui/button";
import { Dialog, ConfirmDialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/form";
import { EmptyState, ErrorState } from "@/components/ui/status";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import type { Category, CategoryKind } from "@/types/models";

/**
 * Category management for every module that uses the shared picker. Deleting is
 * refused while records still reference the category — the action states the
 * count and this UI passes that sentence through untouched, so the consequence is
 * never softened.
 */

// kind -> the dashboard module that files rows under it, not a display label.
const KIND_MODULE: Record<CategoryKind, string> = {
  note: "note",
  resource: "learning",
  event: "calendar",
  file: "vault",
  snippet: "code",
  project: "project",
};

function titleCase(value: string): string {
  return value ? `${value[0].toUpperCase()}${value.slice(1)}` : "";
}

export function CategoryManager({
  ownerId,
  kind,
  categories: initialCategories = [],
  className,
}: {
  ownerId: string;
  kind: CategoryKind;
  categories?: Category[];
  className?: string;
}) {
  const { notify } = useToast();
  const [rows, setRows] = useState<Category[]>(initialCategories);
  const [name, setName] = useState("");
  const [color, setColor] = useState("");
  const [busy, setBusy] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<Category | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; value: string } | null>(null);

  const refresh = useCallback(async () => {
    const result = await loadCategories(ownerId, kind);
    if (result.ok && result.data) setRows(result.data);
    return result;
  }, [ownerId, kind]);

  const label = KIND_MODULE[kind];

  const sorted = useMemo(
    () => [...rows].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    [rows],
  );

  async function run(action: () => Promise<{ ok: boolean; error?: string }>, success: string) {
    setBusy(true);
    const result = await action();
    setBusy(false);
    if (result.ok) {
      await refresh();
      notify("success", success);
    } else {
      notify("error", "Change not saved", result.error);
    }
    return result;
  }

  async function handleCreate(event: React.FormEvent) {
    event.preventDefault();
    const form = new FormData();
    form.set("kind", kind);
    form.set("name", name);
    if (color.trim()) form.set("color", color.trim());
    const result = await run(() => createCategory(form), `Added ${name.trim()}`);
    if (result.ok) {
      setName("");
      setColor("");
    }
  }

  async function handleRename(category: Category, next: string) {
    setRenaming(null);
    if (next.trim() === category.name) return;
    const form = new FormData();
    form.set("id", category.id);
    form.set("name", next.trim());
    if (category.color) form.set("color", category.color);
    await run(() => renameCategory(form), "Category renamed");
  }

  async function handleDelete(category: Category) {
    setPendingDelete(null);
    await run(() => deleteCategory(category.id), `Deleted ${category.name}`);
  }

  async function handleMove(category: Category, direction: "up" | "down") {
    const form = new FormData();
    form.set("id", category.id);
    form.set("direction", direction);
    await run(() => reorderCategory(form), "Order updated");
  }

  return (
    <div className={cn("flex flex-col gap-4", className)}>
      <form onSubmit={handleCreate} className="flex flex-wrap items-end gap-3">
        <div className="min-w-40 flex-1">
          <Input
            id={`new-${kind}-category`}
            label={`New ${label} category`}
            value={name}
            maxLength={60}
            placeholder="Networking"
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <div className="w-28">
          <Input
            id={`new-${kind}-color`}
            label="Colour"
            hint="Hex, optional"
            type="color"
            value={color || "#BFC8D5"}
            onChange={(event) => setColor(event.target.value)}
          />
        </div>
        <Button type="submit" variant="secondary" size="sm" isPending={busy} disabled={!name.trim()}>
          <Plus className="size-3.5" />
          Add
        </Button>
      </form>

      {sorted.length === 0 ? (
        <EmptyState
          title={`No ${label} categories yet`}
          description="Categories group the list on the left. Add one above to start."
        />
      ) : (
        <ul className="divide-y divide-border rounded-md border border-border bg-surface">
          {sorted.map((category, index) => (
            <li key={category.id} className="flex items-center gap-3 px-4 py-2.5">
              <span
                aria-hidden
                className="size-2.5 shrink-0 rounded-full border border-border"
                style={{ background: category.color ?? "transparent" }}
              />
              <span className="sr-only">
                {index === 0 ? "First" : index === sorted.length - 1 ? "Last" : `Position ${index + 1}`}
              </span>

              {renaming?.id === category.id ? (
                <input
                  autoFocus
                  aria-label={`Rename ${category.name}`}
                  value={renaming.value}
                  maxLength={60}
                  onChange={(event) => setRenaming({ id: category.id, value: event.target.value })}
                  onBlur={() => handleRename(category, renaming.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      handleRename(category, renaming.value);
                    }
                    if (event.key === "Escape") setRenaming(null);
                  }}
                  className="h-8 min-w-0 flex-1 rounded-sm border border-border bg-surface px-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-1"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setRenaming({ id: category.id, value: category.name })}
                  className="min-w-0 flex-1 truncate rounded-sm text-left text-sm text-foreground hover:text-accent"
                >
                  {category.name}
                </button>
              )}

              <span className="flex shrink-0 items-center gap-0.5">
                <IconButton
                  label={`Move ${category.name} up`}
                  disabled={busy || index === 0}
                  onClick={() => handleMove(category, "up")}
                >
                  <ArrowUp className="size-3.5" />
                </IconButton>
                <IconButton
                  label={`Move ${category.name} down`}
                  disabled={busy || index === sorted.length - 1}
                  onClick={() => handleMove(category, "down")}
                >
                  <ArrowDown className="size-3.5" />
                </IconButton>
                <IconButton
                  label={`Delete ${category.name}`}
                  variant="ghost"
                  disabled={busy}
                  onClick={() => setPendingDelete(category)}
                >
                  <Trash2 className="size-3.5 text-danger" />
                </IconButton>
              </span>
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title={`Delete ${pendingDelete?.name ?? "category"}?`}
        confirmLabel="Delete category"
        isPending={busy}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => pendingDelete && handleDelete(pendingDelete)}
        body={
          <p>
            The category is removed from the {label} list. Nothing is deleted from your records, and
            anything still using it keeps the old label until the next save. The workspace refuses
            the delete while records still reference it.
          </p>
        }
      />
    </div>
  );
}

export function CategoryManagerDialog({
  open,
  onClose,
  ownerId,
  kind,
  categories,
}: {
  open: boolean;
  onClose: () => void;
  ownerId: string;
  kind: CategoryKind;
  categories?: Category[];
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`${titleCase(KIND_MODULE[kind])} categories`}
      description="Renaming and reordering here updates every module that uses this kind."
      footer={
        <Button variant="secondary" onClick={onClose}>
          Done
        </Button>
      }
    >
      {categories === undefined ? (
        <CategoryLoader ownerId={ownerId} kind={kind} />
      ) : (
        <CategoryManager ownerId={ownerId} kind={kind} categories={categories} />
      )}
    </Dialog>
  );
}

export function CategoryManagerButton({
  ownerId,
  kind,
  categories,
  label = "Manage",
}: {
  ownerId: string;
  kind: CategoryKind;
  /** Pass the list the page already rendered; omit to let the dialog read it. */
  categories?: Category[];
  label?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-sm text-xs text-foreground-muted underline underline-offset-2 hover:text-foreground"
      >
        {label}
      </button>
      <CategoryManagerDialog
        open={open}
        onClose={() => setOpen(false)}
        ownerId={ownerId}
        kind={kind}
        categories={categories}
      />
    </>
  );
}

/** Fallback for a manager opened from a page that did not render the list. */
function CategoryLoader({ ownerId, kind }: { ownerId: string; kind: CategoryKind }) {
  const [rows, setRows] = useState<Category[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    void loadCategories(ownerId, kind).then((result) => {
      if (!active) return;
      if (result.ok && result.data) setRows(result.data);
      else setFailed(true);
    });
    return () => {
      active = false;
    };
  }, [ownerId, kind]);

  if (failed) {
    return (
      <ErrorState
        title="Categories unavailable"
        message="The category list could not be read. Close and reopen this dialog to try again."
      />
    );
  }

  if (!rows) {
    return <p className="text-sm text-foreground-muted">Loading categories…</p>;
  }

  return <CategoryManager ownerId={ownerId} kind={kind} categories={rows} />;
}
