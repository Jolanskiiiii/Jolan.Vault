"use client";

import { useMemo, useState } from "react";
import { CircleCheck, Loader2, Save, X } from "lucide-react";
import { deleteEntry, saveEntry } from "@/lib/actions/journal";
import { RichTextEditor, type RichTextValue } from "@/components/editor/rich-text";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { formatDate, formatTime, parseTags } from "@/lib/utils";
import type { JournalEntry } from "@/types/models";

/**
 * One day of the journal. Saving upserts the single document for that
 * Asia/Manila date; there is no autosave and no draft written during a render.
 *
 * Moving the date relocates the entry, and the action refuses to overwrite a day
 * that already has its own entry.
 */

type Snapshot = {
  entryDate: string;
  title: string;
  mood: string;
  tags: string;
  body: RichTextValue;
};

function snapshotOf(entry: JournalEntry): Snapshot {
  return {
    entryDate: entry.entryDate,
    title: entry.title,
    mood: entry.mood ?? "",
    tags: (entry.tags ?? []).join(", "),
    body: { markdown: entry.markdown, html: entry.html },
  };
}

export function EntryForm({ entry }: { entry: JournalEntry }) {
  const { notify } = useToast();
  const baseline = useMemo(() => snapshotOf(entry), [entry]);
  const [values, setValues] = useState<Snapshot>(baseline);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const exists = Boolean(entry.createdAt);
  const dirty = JSON.stringify(values) !== JSON.stringify(baseline);
  const tagList = parseTags(values.tags);

  function patch(next: Partial<Snapshot>) {
    setValues((current) => ({ ...current, ...next }));
    setFieldErrors({});
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});
    setPending(true);

    const form = new FormData();
    form.set("entryDate", values.entryDate);
    form.set("title", values.title);
    form.set("mood", values.mood);
    form.set("markdown", values.body.markdown);
    form.set("html", values.body.html);
    form.set("tags", tagList.join(","));
    if (exists) form.set("entryId", entry.id);

    const result = await saveEntry(form);
    setPending(false);

    if (!result.ok) {
      setFieldErrors(result.fieldErrors ?? {});
      setFormError(result.error);
      notify("error", "Entry not saved", result.error);
      return;
    }

    setSavedAt(new Date().toISOString());
    notify("success", exists ? "Entry saved" : "Entry started");
  }

  async function handleDelete() {
    setPending(true);
    const form = new FormData();
    form.set("entryId", entry.id);
    const result = await deleteEntry(form);
    setPending(false);
    setConfirmDelete(false);
    if (!result.ok) notify("error", "Entry not deleted", result.error);
  }

  return (
    <div className="flex flex-col gap-5">
      <form onSubmit={handleSubmit} aria-label={`Journal entry for ${entry.entryDate}`} noValidate>
        <div className="grid gap-4 sm:grid-cols-[9rem_minmax(0,1fr)]">
          <Input
            label="Date"
            name="entryDate"
            type="date"
            required
            value={values.entryDate}
            error={fieldErrors.entryDate?.[0]}
            hint={exists ? "Changing this moves the entry." : "The day this entry belongs to."}
            onChange={(event) => patch({ entryDate: event.target.value })}
          />
          <Input
            label="Title"
            name="title"
            value={values.title}
            maxLength={160}
            autoComplete="off"
            placeholder="Optional — the date already heads the page"
            error={fieldErrors.title?.[0]}
            onChange={(event) => patch({ title: event.target.value })}
          />
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-[10rem_minmax(0,1fr)]">
          <Input
            label="Mood"
            name="mood"
            value={values.mood}
            maxLength={40}
            autoComplete="off"
            placeholder="steady"
            error={fieldErrors.mood?.[0]}
            hint="One word, optional."
            onChange={(event) => patch({ mood: event.target.value })}
          />
          <Input
            label="Tags"
            name="tags"
            value={values.tags}
            autoComplete="off"
            placeholder="work, family"
            error={fieldErrors.tags?.[0]}
            hint="Comma separated. Stored lowercased without duplicates."
            onChange={(event) => patch({ tags: event.target.value })}
          />
        </div>

        <div className="mt-4 flex flex-col gap-2">
          <p className="eyebrow">Entry</p>
          <RichTextEditor
            initialMarkdown={values.body.markdown}
            ariaLabel="Journal entry body"
            placeholder="What happened, what you thought, what you would tell future you."
            minHeight={320}
            onChange={(body) => setValues((current) => ({ ...current, body }))}
          />
          {fieldErrors.markdown?.[0] ? (
            <p role="alert" className="text-xs text-danger">
              {fieldErrors.markdown[0]}
            </p>
          ) : null}
        </div>

        {tagList.length > 0 ? (
          <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Tags on this entry">
            {tagList.map((tag) => (
              <li
                key={tag}
                className="rounded-sm border border-border bg-surface-elevated px-2 py-0.5 font-mono text-xs text-foreground-muted"
              >
                #{tag}
              </li>
            ))}
          </ul>
        ) : null}

        {formError ? (
          <p role="alert" className="mt-4 text-sm text-danger">
            {formError}
          </p>
        ) : null}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <p aria-live="polite" className="flex items-center gap-1.5 text-xs text-foreground-muted">
            {pending ? (
              <>
                <Loader2 className="size-3.5 animate-spin text-accent" aria-hidden />
                Saving
              </>
            ) : dirty ? (
              <>
                <span className="size-1.5 rounded-full bg-warning" aria-hidden />
                Unsaved changes
              </>
            ) : savedAt ? (
              <>
                <CircleCheck className="size-3.5 text-success" aria-hidden />
                Saved {formatTime(savedAt)}
              </>
            ) : exists ? (
              <>Last written {formatDate(entry.updatedAt, "d MMM yyyy · HH:mm")}</>
            ) : (
              <>Nothing saved yet</>
            )}
          </p>

          <div className="flex items-center gap-2">
            {exists ? (
              <Button variant="ghost" onClick={() => setConfirmDelete(true)} disabled={pending}>
                <X className="size-4" aria-hidden />
                Delete entry
              </Button>
            ) : null}
            <Button type="submit" isPending={pending}>
              <Save className="size-4" aria-hidden />
              {exists ? "Save entry" : "Save this day"}
            </Button>
          </div>
        </div>
      </form>

      {exists ? (
        <ConfirmDialog
          open={confirmDelete}
          title="Delete this day's entry?"
          confirmLabel="Delete entry"
          isPending={pending}
          onCancel={() => setConfirmDelete(false)}
          onConfirm={handleDelete}
          body={
            <p>
              The entry for {formatDate(`${entry.entryDate}T00:00:00`, "d MMMM yyyy")} is removed
              permanently, including its tags. That day becomes empty again and your streak is
              recalculated from what is actually stored.
            </p>
          }
        />
      ) : null}
    </div>
  );
}
