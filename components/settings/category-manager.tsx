"use client";

import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowDown, ArrowUp, Pencil, Plus, Tags, Trash2 } from "lucide-react";
import { Button, IconButton } from "@/components/ui/button";
import { Dialog, ConfirmDialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/form";
import { Card, CardBody, CardHeader } from "@/components/ui/surface";
import { EmptyState } from "@/components/ui/status";
import { useToast } from "@/components/ui/toast";
import { applyFieldErrors, valuesToFormData } from "@/components/settings/form-utils";
import { categoryFormSchema, type CategoryFormInput } from "@/components/settings/schemas";
import {
  createCategory,
  deleteCategory,
  reorderCategory,
  renameCategory,
} from "@/lib/actions/categories";
import { CATEGORY_KINDS, type Category, type CategoryKind } from "@/types/models";

const KIND_LABELS: Record<CategoryKind, string> = {
  note: "Notes",
  resource: "Resources",
  event: "Events",
  file: "Files",
  snippet: "Snippets",
  project: "Projects",
};

type DialogState =
  | { mode: "create"; kind: CategoryKind }
  | { mode: "rename"; category: Category }
  | null;

function Swatch({ color }: { color: string | null }) {
  return (
    <span
      aria-hidden
      className="size-2.5 shrink-0 rounded-full border border-border"
      style={color ? { backgroundColor: color } : undefined}
    />
  );
}

function CategoryForm({
  target,
  onDone,
}: {
  target: Exclude<DialogState, null>;
  onDone: () => void;
}) {
  const { notify } = useToast();
  const started = target.mode === "rename" ? target.category : null;
  const [pending, setPending] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setError,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(categoryFormSchema),
    defaultValues: { name: started?.name ?? "", color: started?.color ?? "" },
  });

  useEffect(() => {
    reset({ name: started?.name ?? "", color: started?.color ?? "" });
    setPending(false);
  }, [reset, started?.id, started?.name, started?.color]);

  const color = watch("color");

  async function onSubmit(values: CategoryFormInput) {
    setPending(true);
    const result =
      target.mode === "rename"
        ? await renameCategory(
            valuesToFormData({
              id: target.category.id,
              name: values.name,
              color: values.color,
            }),
          )
        : await createCategory(
            valuesToFormData({ kind: target.kind, name: values.name, color: values.color }),
          );
    setPending(false);

    if (!result.ok) {
      applyFieldErrors<CategoryFormInput>(result.fieldErrors, setError);
      notify("error", started ? "Category not renamed" : "Category not created", result.error);
      return;
    }
    notify("success", started ? "Category renamed" : "Category created");
    onDone();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      <Input
        label="Name"
        required
        autoFocus
        maxLength={60}
        placeholder="Research"
        error={errors.name?.message}
        {...register("name")}
      />
      <Input
        label="Colour"
        placeholder="#8B7CC9"
        hint="Optional. Six-digit hex, used for the dot in pickers."
        error={errors.color?.message}
        {...register("color")}
      />
      <div className="flex items-center gap-2 text-xs text-foreground-subtle">
        <Swatch color={color.trim() || null} />
        Preview of the dot next to this category.
      </div>
      <div className="flex justify-end gap-3 pt-2">
        <Button variant="secondary" onClick={onDone} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" isPending={pending}>
          {started ? "Save name" : "Create category"}
        </Button>
      </div>
    </form>
  );
}

export function CategoryManager({ categories }: { categories: Category[] }) {
  const { notify } = useToast();
  const [dialog, setDialog] = useState<DialogState>(null);
  const [confirming, setConfirming] = useState<Category | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const groups = useMemo(
    () =>
      CATEGORY_KINDS.map((kind) => ({
        kind,
        items: categories
          .filter((category) => category.kind === kind)
          .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
      })),
    [categories],
  );

  const total = categories.length;

  async function move(category: Category, direction: "up" | "down") {
    setBusy(`${category.id}:${direction}`);
    const result = await reorderCategory(valuesToFormData({ id: category.id, direction }));
    setBusy(null);
    if (!result.ok) notify("error", "Order unchanged", result.error);
  }

  async function remove(category: Category) {
    setBusy(category.id);
    const result = await deleteCategory(category.id);
    setBusy(null);
    setConfirming(null);
    if (!result.ok) notify("error", "Category kept", result.error);
    else notify("success", `"${category.name}" deleted`);
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title="Categories"
          description={
            total === 0
              ? "No categories yet — every module below starts from an empty list."
              : `${total} ${total === 1 ? "category" : "categories"} across the workspace. Names are unique inside each group.`
          }
        />
        <CardBody className="space-y-7">
          {total === 0 ? (
            <EmptyState
              icon={Tags}
              title="No categories"
              description="Categories label notes, resources, snippets, events and projects. Create one here and it appears in those pickers."
            />
          ) : null}

          {groups.map((group) => (
            <section key={group.kind} className="space-y-3" aria-labelledby={`kind-${group.kind}`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 id={`kind-${group.kind}`} className="eyebrow">
                  {KIND_LABELS[group.kind]}
                  <span className="ml-2 font-mono text-foreground-subtle">{group.items.length}</span>
                </h3>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setDialog({ mode: "create", kind: group.kind })}
                >
                  <Plus className="size-3.5" />
                  Add
                </Button>
              </div>

              {group.items.length === 0 ? (
                <p className="rounded-sm border border-dashed border-border px-3 py-3 text-xs text-foreground-subtle">
                  Nothing filed under {KIND_LABELS[group.kind].toLowerCase()} yet.
                </p>
              ) : (
                <ul className="divide-y divide-border overflow-hidden rounded-sm border border-border">
                  {group.items.map((category, index) => (
                    <li
                      key={category.id}
                      className="flex items-center gap-3 bg-surface-elevated px-3 py-2"
                    >
                      <Swatch color={category.color} />
                      <span className="min-w-0 flex-1 truncate text-sm text-foreground">
                        {category.name}
                      </span>
                      <span className="hidden font-mono text-xs text-foreground-subtle sm:inline">
                        {category.sortOrder}
                      </span>
                      <div className="flex items-center gap-1">
                        <IconButton
                          label={`Move ${category.name} up`}
                          disabled={index === 0 || busy !== null}
                          onClick={() => move(category, "up")}
                          className="size-8 disabled:opacity-35"
                        >
                          <ArrowUp className="size-3.5" />
                        </IconButton>
                        <IconButton
                          label={`Move ${category.name} down`}
                          disabled={index === group.items.length - 1 || busy !== null}
                          onClick={() => move(category, "down")}
                          className="size-8 disabled:opacity-35"
                        >
                          <ArrowDown className="size-3.5" />
                        </IconButton>
                        <IconButton
                          label={`Rename ${category.name}`}
                          onClick={() => setDialog({ mode: "rename", category })}
                          className="size-8"
                        >
                          <Pencil className="size-3.5" />
                        </IconButton>
                        <IconButton
                          label={`Delete ${category.name}`}
                          onClick={() => setConfirming(category)}
                          className="size-8 hover:text-danger"
                        >
                          <Trash2 className="size-3.5" />
                        </IconButton>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </CardBody>
      </Card>

      <Dialog
        open={dialog !== null}
        onClose={() => setDialog(null)}
        title={dialog?.mode === "rename" ? "Rename category" : "New category"}
        description={
          dialog?.mode === "rename"
            ? "Projects match a category by name, so renaming moves them with it."
            : dialog
              ? `Added to ${KIND_LABELS[dialog.kind]}.`
              : undefined
        }
        size="sm"
      >
        {dialog ? <CategoryForm target={dialog} onDone={() => setDialog(null)} /> : null}
      </Dialog>

      <ConfirmDialog
        open={confirming !== null}
        isPending={busy === confirming?.id}
        title="Delete category"
        confirmLabel="Delete category"
        onCancel={() => setConfirming(null)}
        onConfirm={() => confirming && void remove(confirming)}
        body={
          confirming ? (
            <>
              <p>
                <span className="text-foreground">“{confirming.name}”</span> ({confirming.kind}) will be
                removed from the workspace. This cannot be undone.
              </p>
              <p className="mt-3">
                The delete is refused while any note, resource, snippet, event or project still points
                at it, and the message says how many. Nothing is untagged automatically — retag or
                delete those items first.
              </p>
            </>
          ) : null
        }
      />
    </div>
  );
}
