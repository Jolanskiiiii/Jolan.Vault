"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createSnippet, updateSnippet } from "@/lib/actions/snippets";
import { Button } from "@/components/ui/button";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/form";
import { ErrorState } from "@/components/ui/status";
import { useToast } from "@/components/ui/toast";
import {
  CategoryPicker,
  type CategoryOption,
} from "@/components/categories/category-picker";
import { CODE_CHAR_CAP, LANGUAGE_LABELS, LANGUAGE_LIST } from "@/components/snippets/language-labels";
import { cn } from "@/lib/utils";
import type { CodeLanguage } from "@/types/models";

export type SnippetFormInitial = {
  title?: string;
  code?: string;
  language?: CodeLanguage;
  description?: string;
  categoryId?: string | null;
  tags?: string[];
  favorite?: boolean;
};

const LANGUAGE_OPTIONS = LANGUAGE_LIST.map((language) => ({
  value: language,
  label: LANGUAGE_LABELS[language],
}));

/**
 * Shared by the new-snippet page and the edit dialog. The character counter reads
 * the same 40k limit the server enforces, but it is guidance only: the action
 * rejects anything longer regardless of what this form says.
 */
export function SnippetForm({
  snippetId,
  initial,
  ownerId,
  categories,
  submitLabel,
  onCancel,
  onCreated,
}: {
  snippetId?: string;
  initial?: SnippetFormInitial;
  /** Passed to the shared CategoryPicker. */
  ownerId: string;
  /** Pre-rendered options; omit them and the picker loads its own through the action. */
  categories?: CategoryOption[];
  submitLabel?: string;
  onCancel?: () => void;
  onCreated?: (id: string) => void;
}) {
  const router = useRouter();
  const { notify } = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const [isPending, start] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [code, setCode] = useState(initial?.code ?? "");
  const [categoryId, setCategoryId] = useState(initial?.categoryId ?? "");
  const isEdit = Boolean(snippetId);
  const overCap = code.length > CODE_CHAR_CAP;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setFormError(null);
    setFieldErrors({});

    start(async () => {
      const result = snippetId
        ? await updateSnippet(snippetId, formData)
        : await createSnippet(formData);

      if (!result.ok) {
        setFieldErrors(result.fieldErrors ?? {});
        setFormError(result.error);
        notify("error", result.error);
        formRef.current?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus();
        return;
      }

      if (snippetId) {
        notify("success", "Snippet updated");
        onCancel?.();
        return;
      }

      const id = result.data?.id;
      if (id) {
        notify("success", "Snippet saved");
        if (onCreated) onCreated(id);
        else router.push(`/dashboard/snippets/${id}`);
      }
    });
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="flex flex-col gap-5" noValidate>
      {formError ? <ErrorState title="Not saved" message={formError} /> : null}

      <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_11rem]">
        <Input
          label="Title"
          name="title"
          required
          maxLength={160}
          autoComplete="off"
          placeholder="Idempotent upsert in Postgres"
          error={fieldErrors.title?.[0]}
          defaultValue={initial?.title ?? ""}
        />

        <Select
          label="Language"
          name="language"
          options={LANGUAGE_OPTIONS}
          defaultValue={initial?.language ?? "typescript"}
          error={fieldErrors.language?.[0]}
        />
      </div>

      <Textarea
        label="Code"
        name="code"
        required
        rows={16}
        value={code}
        onChange={(event) => setCode(event.target.value)}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        wrap="soft"
        aria-describedby="jv-code-count"
        className={cn(
          "font-mono text-[13px] leading-relaxed",
          overCap && "border-danger",
        )}
        error={fieldErrors.code?.[0]}
      />

      <p id="jv-code-count" aria-live="polite" className={cn("-mt-3 font-mono text-xs tabular-nums", overCap ? "text-danger" : "text-foreground-subtle")}>
        {code.length.toLocaleString("en-US")} of {CODE_CHAR_CAP.toLocaleString("en-US")} characters
        {overCap ? " — trim it before saving." : ""}
      </p>

      <Textarea
        label="What it does"
        name="description"
        rows={3}
        maxLength={1000}
        placeholder="The problem this solves, and the part worth remembering."
        error={fieldErrors.description?.[0]}
        defaultValue={initial?.description ?? ""}
      />

      <div className="grid gap-5 sm:grid-cols-2">
        <CategoryPicker
          ownerId={ownerId}
          kind="snippet"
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
          autoComplete="off"
          placeholder="postgres, upsert"
          hint="Comma separated, lowercase."
          error={fieldErrors.tags?.[0]}
          defaultValue={(initial?.tags ?? []).join(", ")}
        />
      </div>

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
          {submitLabel ?? (isEdit ? "Save changes" : "Save snippet")}
        </Button>
      </div>
    </form>
  );
}
