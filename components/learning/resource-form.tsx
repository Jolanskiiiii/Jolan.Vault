"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Star } from "lucide-react";
import { createResource, updateResource } from "@/lib/actions/learning";
import { Button } from "@/components/ui/button";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/form";
import { ErrorState } from "@/components/ui/status";
import { useToast } from "@/components/ui/toast";
import {
  CategoryPicker,
  type CategoryOption,
} from "@/components/categories/category-picker";
import { RESOURCE_STATUSES, type ResourceStatus } from "@/types/models";
import { RESOURCE_LABELS } from "@/components/learning/resource-labels";

export type ResourceFormInitial = {
  title?: string;
  url?: string;
  summary?: string;
  status?: ResourceStatus;
  categoryId?: string | null;
  tags?: string[];
  favorite?: boolean;
  fileId?: string | null;
};

type ResourceFormProps = {
  /** Present turns the form into an editor; absent means "create". */
  resourceId?: string;
  initial?: ResourceFormInitial;
  /** Passed straight to the shared CategoryPicker, which reads the owner's list. */
  ownerId: string;
  /** Pre-rendered options; omit them and the picker loads its own through the action. */
  categories?: CategoryOption[];
  /** Vault files offered as a link target. Empty is a valid answer. */
  files?: Array<{ id: string; name: string }>;
  submitLabel?: string;
  onCancel?: () => void;
  onCreated?: (id: string) => void;
};

const STATUS_OPTIONS = RESOURCE_STATUSES.map((status) => ({
  value: status,
  label: RESOURCE_LABELS[status],
}));

/**
 * One form for the new-resource page and the edit dialog, so the two can never
 * drift apart. The values are posted as FormData and validated on the server;
 * nothing here is treated as a security boundary.
 */
export function ResourceForm({
  resourceId,
  initial,
  ownerId,
  categories,
  files = [],
  submitLabel,
  onCancel,
  onCreated,
}: ResourceFormProps) {
  const router = useRouter();
  const { notify } = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const [isPending, start] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [categoryId, setCategoryId] = useState(initial?.categoryId ?? "");
  const isEdit = Boolean(resourceId);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setFormError(null);
    setFieldErrors({});

    start(async () => {
      const result = resourceId
        ? await updateResource(resourceId, formData)
        : await createResource(formData);

      if (!result.ok) {
        setFieldErrors(result.fieldErrors ?? {});
        setFormError(result.error);
        notify("error", result.error);
        formRef.current?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus();
        return;
      }

      if (resourceId) {
        notify("success", "Resource updated");
        formRef.current?.reset();
        onCancel?.();
        return;
      }

      const id = result.data?.id;
      if (id) {
        notify("success", "Resource added");
        if (onCreated) onCreated(id);
        else router.push(`/dashboard/learning/${id}`);
      }
    });
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="flex flex-col gap-5" noValidate>
      {formError ? <ErrorState title="Not saved" message={formError} /> : null}

      <Input
        label="Title"
        name="title"
        required
        maxLength={160}
        autoComplete="off"
        placeholder="Rebuilding the parser"
        error={fieldErrors.title?.[0]}
        defaultValue={initial?.title ?? ""}
      />

      <div className="grid gap-5 sm:grid-cols-2">
        <Input
          label="Link"
          name="url"
          type="url"
          maxLength={500}
          placeholder="https://"
          inputMode="url"
          autoComplete="off"
          hint="A course, article, book page or reference."
          error={fieldErrors.url?.[0]}
          defaultValue={initial?.url ?? ""}
        />

        <Select
          label="Stage"
          name="status"
          options={STATUS_OPTIONS}
          defaultValue={initial?.status ?? "ToLearn"}
          hint="Moving into Learning and Completed stamps the dates for you."
          error={fieldErrors.status?.[0]}
        />
      </div>

      <Textarea
        label="Summary and notes"
        name="summary"
        rows={5}
        maxLength={500}
        placeholder="What it covers, why it is worth the time, where you left off."
        hint="Markdown is supported: headings, lists, links and fenced code."
        error={fieldErrors.summary?.[0]}
        defaultValue={initial?.summary ?? ""}
      />

      <div className="grid gap-5 sm:grid-cols-2">
        <CategoryPicker
          ownerId={ownerId}
          kind="resource"
          value={categoryId}
          onChange={setCategoryId}
          categories={categories}
          emptyLabel={categories?.length ? "No category" : "No categories yet"}
          hint="Categories are shared with the rest of the workspace."
          error={fieldErrors.categoryId?.[0]}
        />

        <Input
          label="Tags"
          name="tags"
          maxLength={200}
          placeholder="rust, systems"
          autoComplete="off"
          hint="Comma separated, lowercase."
          error={fieldErrors.tags?.[0]}
          defaultValue={(initial?.tags ?? []).join(", ")}
        />
      </div>

      {/* Always rendered: a missing field would post as "clear the link". */}
      <Select
        label="Linked vault file"
        name="fileId"
        options={[
          { value: "", label: "No linked file" },
          ...files.map((file) => ({ value: file.id, label: `${file.name}` })),
        ]}
        defaultValue={initial?.fileId ?? ""}
        hint={
          files.length
            ? "The file stays in My Vault; this only points at it."
            : "Nothing in the vault to link yet. Use the Link field for a URL."
        }
        error={fieldErrors.fileId?.[0]}
      />

      <Checkbox
        label="Favourite"
        name="favorite"
        value="on"
        defaultChecked={initial?.favorite ?? false}
        hint="Keeps it in the Favourites filter."
      />

      <div className="flex flex-wrap items-center justify-end gap-3">
        {onCancel ? (
          <Button type="button" variant="secondary" onClick={onCancel} disabled={isPending}>
            Cancel
          </Button>
        ) : null}
        <Button type="submit" isPending={isPending}>
          {!isPending && isEdit ? <Star className="size-4" aria-hidden /> : null}
          {submitLabel ?? (isEdit ? "Save changes" : "Add resource")}
        </Button>
      </div>
    </form>
  );
}
