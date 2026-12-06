"use client";

import type { Route } from "next";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CircleCheck, Loader2, NotebookText, Trash2 } from "lucide-react";
import { createNote, updateNote } from "@/lib/actions/notes";
import { CategoryPicker } from "@/components/categories/category-picker";
import { RichTextEditor, type RichTextValue } from "@/components/editor/rich-text";
import { Button } from "@/components/ui/button";
import { Checkbox, Input, Select } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { formatTime, parseTags } from "@/lib/utils";
import type { Note } from "@/types/models";

/**
 * Shared by /dashboard/notes/new and the edit view on a note page.
 *
 * There is no autosave. The single Save button is the only write, and the
 * indicator next to it reports the last thing the server confirmed. Validation
 * runs in `noteInputSchema` on the server; whatever comes back in `fieldErrors`
 * is shown against the field, so the rules live in one place.
 */

type Snapshot = {
  title: string;
  body: RichTextValue;
  categoryId: string;
  projectId: string;
  tags: string;
  favorite: boolean;
};

function initialSnapshot(note?: Note): Snapshot {
  return {
    title: note?.title ?? "",
    // The stored html travels with the record so a title-only save does not
    // blank it out. Markdown is what the pages render.
    body: { markdown: note?.markdown ?? "", html: note?.html ?? "" },
    categoryId: note?.categoryId ?? "",
    projectId: note?.projectId ?? "",
    tags: (note?.tags ?? []).join(", "),
    favorite: note?.favorite ?? false,
  };
}

export type SaveState = "idle" | "dirty" | "saving" | "saved" | "error";

export function NoteForm({
  ownerId,
  note,
  categories,
  projects,
  cancelHref,
}: {
  ownerId: string;
  /** Absent on the new-note page. */
  note?: Note;
  categories: Array<{ id: string; name: string; color: string | null }>;
  projects: Array<{ id: string; title: string }>;
  cancelHref?: string;
}) {
  const router = useRouter();
  const { notify } = useToast();
  const baseline = useMemo(() => initialSnapshot(note), [note]);

  const [values, setValues] = useState<Snapshot>(baseline);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [state, setState] = useState<SaveState>("idle");
  const [savedAt, setSavedAt] = useState<string | null>(null);

  const isEdit = Boolean(note);
  const dirty = JSON.stringify(values) !== JSON.stringify(baseline);
  const effectiveState: SaveState = state === "idle" && dirty ? "dirty" : state;

  function patch(next: Partial<Snapshot>) {
    setValues((current) => ({ ...current, ...next }));
    setFieldErrors({});
  }

  const tagList = parseTags(values.tags);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});
    setState("saving");

    const form = new FormData();
    form.set("title", values.title);
    form.set("markdown", values.body.markdown);
    form.set("html", values.body.html);
    form.set("categoryId", values.categoryId);
    form.set("projectId", values.projectId);
    form.set("favorite", values.favorite ? "true" : "");
    for (const tag of tagList) form.append("tags", tag);
    if (note) form.set("noteId", note.id);

    const result = isEdit ? await updateNote(form) : await createNote(form);

    if (!result.ok) {
      setState("error");
      setFieldErrors(result.fieldErrors ?? {});
      setFormError(result.error);
      notify("error", "Note not saved", result.error);
      return;
    }

    // updateNote is the only one of the two that returns the stored record.
    if ("note" in result.data) {
      const stored = result.data.note;
      // Re-baseline from what the server wrote, not from what was typed, so the
      // indicator describes the stored record.
      setValues({
        title: stored.title,
        body: values.body,
        categoryId: stored.categoryId ?? "",
        projectId: stored.projectId ?? "",
        tags: (stored.tags ?? []).join(", "),
        favorite: stored.favorite,
      });
      setSavedAt(new Date().toISOString());
      setState("saved");
      notify("success", "Note saved");
      return;
    }

    // createNote redirects on success; keep the button honest until it does.
    setState("saved");
    setSavedAt(new Date().toISOString());
  }

  const indicator = (
    <p
      aria-live="polite"
      className="flex items-center gap-1.5 text-xs text-foreground-muted"
      data-save-state={effectiveState}
    >
      {effectiveState === "saving" ? (
        <>
          <Loader2 className="size-3.5 animate-spin text-accent" aria-hidden />
          Saving
        </>
      ) : effectiveState === "dirty" ? (
        <>
          <span className="size-1.5 rounded-full bg-warning" aria-hidden />
          Unsaved changes
        </>
      ) : effectiveState === "saved" ? (
        <>
          <CircleCheck className="size-3.5 text-success" aria-hidden />
          {savedAt ? `Saved ${formatTime(savedAt)}` : "Saved"}
        </>
      ) : effectiveState === "error" ? (
        <span className="text-danger">Last save failed</span>
      ) : (
        <span>Nothing to save yet</span>
      )}
    </p>
  );

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5" aria-label="Note">
      <Input
        label="Title"
        name="title"
        required
        maxLength={160}
        autoComplete="off"
        value={values.title}
        error={fieldErrors.title?.[0]}
        hint="Short and specific — it is what the list shows first."
        onChange={(event) => patch({ title: event.target.value })}
      />

      {formError ? (
        <p role="alert" className="text-sm text-danger">
          {formError}
        </p>
      ) : null}

      <div className="flex flex-col gap-4">
        <p className="eyebrow">Body</p>
        <RichTextEditor
          initialMarkdown={values.body.markdown}
          ariaLabel="Note body"
          onChange={(body) => setValues((current) => ({ ...current, body }))}
        />
        {fieldErrors.markdown?.[0] ? (
          <p role="alert" className="text-xs text-danger">
            {fieldErrors.markdown[0]}
          </p>
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <CategoryPicker
          ownerId={ownerId}
          kind="note"
          value={values.categoryId}
          onChange={(categoryId) => patch({ categoryId })}
          categories={categories}
          error={fieldErrors.categoryId?.[0]}
          hint="Categories are shared with the rest of the workspace."
        />

        <Select
          label="Linked project"
          name="projectId"
          value={values.projectId}
          error={fieldErrors.projectId?.[0]}
          hint="Optional. Keeps the note with the work it belongs to."
          options={[
            { value: "", label: "No project" },
            ...projects.map((project) => ({ value: project.id, label: project.title })),
          ]}
          onChange={(event) => patch({ projectId: event.target.value })}
        />
      </div>

      <Input
        label="Tags"
        name="tags"
        value={values.tags}
        autoComplete="off"
        error={fieldErrors.tags?.[0]}
        hint="Comma separated. Stored lowercased without duplicates."
        placeholder="firebase, caching, review"
        onChange={(event) => patch({ tags: event.target.value })}
      />

      {tagList.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5" aria-label="Tags on this note">
          {tagList.map((tag) => (
            <li
              key={tag}
              className="rounded-sm border border-border bg-surface-elevated px-2 py-0.5 font-mono text-xs text-foreground-muted"
            >
              {tag}
            </li>
          ))}
        </ul>
      ) : null}

      <Checkbox
        label="Mark as favourite"
        hint="Favourites are the first thing the notes list offers."
        name="favorite"
        checked={values.favorite}
        onChange={(event) => patch({ favorite: event.target.checked })}
      />

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <div className="flex items-center gap-3">
          {isEdit ? indicator : null}
          {!isEdit && state === "error" ? (
            <p className="text-xs text-danger">Fix the fields above and send again.</p>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          {cancelHref ? (
            <Button variant="ghost" onClick={() => router.push(cancelHref as Route)}>
              Cancel
            </Button>
          ) : null}
          <Button type="submit" isPending={state === "saving"} disabled={!values.title.trim()}>
            <NotebookText className="size-4" aria-hidden />
            {isEdit ? "Save note" : "Create note"}
          </Button>
        </div>
      </div>

      {!isEdit && dirty ? (
        <p className="flex items-center gap-1.5 text-xs text-foreground-subtle">
          <Trash2 className="size-3.5" aria-hidden />
          Leaving this page discards an unsaved note.
        </p>
      ) : null}
    </form>
  );
}
