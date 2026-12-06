"use client";

import type { Route } from "next";
import { useEffect, useRef, useState, useTransition } from "react";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { Loader2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/form";
import { ErrorState } from "@/components/ui/status";
import { useToast } from "@/components/ui/toast";
import { RichTextEditor } from "@/components/editor/rich-text";
import { TagInput } from "@/components/tasks/tag-input";
import { slugify } from "@/lib/utils";
import { PROJECT_STATUSES, type ProjectStatus } from "@/types/models";
import { projectInputSchema, type ProjectInput } from "@/lib/validation/entities";

/**
 * The shape a Server Action hands back. Declared here rather than imported from
 * `lib/actions/kit` because that module is server-only and this file ships to
 * the browser.
 */
export type ProjectFormResult = {
  ok: boolean;
  error?: string;
  fieldErrors?: Record<string, string[]>;
  data?: { id?: string; slug?: string; slugAdjusted?: boolean };
};

const FIELD_LABEL = "text-xs font-medium tracking-wide text-foreground-muted";

/**
 * Labels live here rather than in `lib/data/projects` because that module is
 * server-only and this component ships to the browser.
 */
const STATUS_LABELS: Record<ProjectStatus, string> = {
  Planning: "Planning",
  Active: "Active",
  OnHold: "On hold",
  Completed: "Completed",
  Archived: "Archived",
};

const STATUS_OPTIONS = PROJECT_STATUSES.map((status) => ({
  value: status,
  label: STATUS_LABELS[status],
}));

// The overview treats these two as "work in flight", so the form says so instead
// of letting the owner discover it on another page.
const STATUS_HINT =
  "Active and Planning are what the overview counts as work in flight.";

export function ProjectForm({
  action,
  values,
  techSuggestions = [],
  coverSuggestions = [],
  submitLabel = "Save project",
  redirectTo,
  onDone,
  onCancel,
}: {
  action: (formData: FormData) => Promise<ProjectFormResult>;
  values?: Partial<ProjectInput> & { projectId?: string };
  techSuggestions?: string[];
  coverSuggestions?: string[];
  submitLabel?: string;
  /**
   * Route to navigate to after a successful save. `{id}` is replaced with the
   * saved project id. Left unset inside the edit dialog, which closes itself
   * through `onDone` instead.
   */
  redirectTo?: string;
  onDone?: (result: ProjectFormResult) => void;
  onCancel?: () => void;
}) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  const { notify } = useToast();
  const slugTouched = useRef(Boolean(values?.slug));
  // The editor owns its document; form state only needs the markdown at submit
  // time, so typing does not re-render the whole field tree.
  const bodyRef = useRef(values?.body ?? "");

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ProjectInput>({
    resolver: zodResolver(projectInputSchema) as Resolver<ProjectInput>,
    defaultValues: {
      title: values?.title ?? "",
      slug: values?.slug ?? "",
      summary: values?.summary ?? "",
      body: values?.body ?? "",
      status: values?.status ?? "Planning",
      category: values?.category ?? "",
      technologies: values?.technologies ?? [],
      coverImagePath: values?.coverImagePath ?? "",
      repositoryUrl: values?.repositoryUrl ?? "",
      demoUrl: values?.demoUrl ?? "",
      featured: values?.featured ?? false,
      publishedToPortfolio: values?.publishedToPortfolio ?? false,
      sortOrder: values?.sortOrder ?? 0,
    },
    mode: "onBlur",
  });

  const title = watch("title");
  const technologies = watch("technologies") ?? [];
  const bodyLength = bodyRef.current.length;

  useEffect(() => {
    if (slugTouched.current) return;
    // Only overwrite while the owner has not edited it, and leave an untouched
    // empty title alone so the required error lands on the title, not the slug.
    if (title.trim()) setValue("slug", slugify(title), { shouldValidate: false });
  }, [title, setValue]);

  const busy = isPending || isSubmitting;

  function submit(input: ProjectInput) {
    setServerError(null);
    const formData = new FormData();
    if (values?.projectId) formData.set("projectId", values.projectId);

    formData.set("title", input.title);
    formData.set("slug", input.slug);
    formData.set("summary", input.summary);
    formData.set("body", bodyRef.current);
    formData.set("status", input.status);
    formData.set("category", input.category ?? "");
    for (const tech of input.technologies) formData.append("technologies", tech);
    formData.set("coverImagePath", input.coverImagePath ?? "");
    formData.set("repositoryUrl", input.repositoryUrl ?? "");
    formData.set("demoUrl", input.demoUrl ?? "");
    if (input.featured) formData.set("featured", "true");
    if (input.publishedToPortfolio) formData.set("publishedToPortfolio", "true");
    formData.set("sortOrder", String(input.sortOrder));

    startTransition(async () => {
      let result: ProjectFormResult;
      try {
        result = (await action(formData)) as ProjectFormResult;
      } catch (error) {
        console.error("[project-form]", error);
        setServerError("The save could not be completed. Check your connection and try again.");
        return;
      }

      if (!result?.ok) {
        const fieldErrors = result?.fieldErrors ?? {};
        for (const [field, messages] of Object.entries(fieldErrors)) {
          setError(field as keyof ProjectInput, {
            type: "server",
            message: messages[0] ?? "Check this field.",
          });
        }
        setServerError(result?.error ?? "Some fields need attention.");
        return;
      }

      const id = result?.data?.id;
      const slug = result?.data?.slug;
      if (result?.data?.slugAdjusted && slug) {
        notify("info", "Slug changed", `Saved at /${slug} because that address was already taken.`);
      } else {
        notify("success", "Project saved", slug ? `Address: /${slug}` : undefined);
      }

      if (redirectTo && id) router.push(redirectTo.replace("{id}", id) as Route);
      onDone?.(result);
    });
  }

  return (
    <form onSubmit={handleSubmit(submit)} className="flex flex-col gap-5" noValidate>
      {serverError ? <ErrorState message={serverError} /> : null}

      <div className="grid gap-5 sm:grid-cols-2">
        <Input
          label="Title"
          required
          error={errors.title?.message}
          autoComplete="off"
          {...register("title")}
        />
        <Input
          label="Slug"
          error={errors.slug?.message}
          hint="Used in the public URL. Generated from the title until you edit it."
          autoComplete="off"
          {...register("slug", {
            onChange: () => {
              slugTouched.current = true;
            },
          })}
        />
      </div>

      <Textarea
        label="Summary"
        rows={2}
        error={errors.summary?.message}
        hint="One or two lines for the portfolio card and search results. Maximum 280 characters."
        {...register("summary")}
      />

      <div className="flex flex-col gap-2">
        <span className={FIELD_LABEL}>
          Body
          {bodyLength > 0 ? (
            <span className="ml-2 font-mono text-[11px] text-foreground-subtle tabular-nums">
              {bodyLength.toLocaleString()} chars
            </span>
          ) : null}
        </span>
        <RichTextEditor
          initialMarkdown={values?.body ?? ""}
          ariaLabel="Project body"
          onChange={({ markdown }) => {
            bodyRef.current = markdown;
            setValue("body", markdown, { shouldValidate: false });
          }}
        />
        {errors.body?.message ? (
          <p role="alert" className="text-xs text-danger">
            {errors.body.message}
          </p>
        ) : null}
        <p className="text-xs text-foreground-subtle">
          Markdown is what gets stored, and the same markup is what the published page renders.
        </p>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Select
          label="Status"
          options={STATUS_OPTIONS}
          error={errors.status?.message}
          hint={STATUS_HINT}
          {...register("status")}
        />
        <Input label="Category" error={errors.category?.message} placeholder="Systems, side project…" {...register("category")} />
      </div>

      <TagInput
        id="project-technologies"
        label="Technologies"
        value={technologies}
        suggestions={techSuggestions}
        error={errors.technologies?.message}
        hint="Comma or Enter to add. These drive the portfolio filter."
        onChange={(next) => setValue("technologies", next, { shouldValidate: true })}
      />

      <div className="grid gap-5 sm:grid-cols-2">
        <Input
          label="Cover image path"
          list={coverSuggestions.length ? "project-cover-paths" : undefined}
          error={errors.coverImagePath?.message}
          placeholder="/covers/atlas.png or files/2026/…"
          autoComplete="off"
          {...register("coverImagePath")}
        />
        <div />
      </div>

      {coverSuggestions.length ? (
        <datalist id="project-cover-paths">
          {coverSuggestions.map((path) => (
            <option key={path} value={path} />
          ))}
        </datalist>
      ) : null}

      <div className="grid gap-5 sm:grid-cols-2">
        <Input
          label="Repository link"
          type="url"
          error={errors.repositoryUrl?.message}
          placeholder="https://github.com/…"
          autoComplete="off"
          {...register("repositoryUrl")}
        />
        <Input
          label="Demo link"
          type="url"
          error={errors.demoUrl?.message}
          placeholder="https://…"
          autoComplete="off"
          {...register("demoUrl")}
        />
      </div>

      <fieldset className="flex flex-col gap-3 rounded-md border border-border px-4 py-4">
        <legend className="px-1 text-xs font-medium tracking-wide text-foreground-muted">
          Publishing
        </legend>
        <Checkbox
          label="Published to the portfolio"
          hint="Unpublished projects stay in this workspace only."
          {...register("publishedToPortfolio")}
        />
        <Checkbox
          label="Featured"
          hint="Featured projects are the ones the portfolio leads with. Requires publishing."
          {...register("featured")}
        />
      </fieldset>

      <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
        {onCancel ? (
          <Button variant="secondary" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
        ) : null}
        <Button type="submit" isPending={busy}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
          {busy ? "Saving" : submitLabel}
        </Button>
      </div>

    </form>
  );
}
