"use client";

import { useState } from "react";
import Link from "next/link";
import { FileText, Pencil, Star, Trash2, Unlink } from "lucide-react";
import {
  addNoteTag,
  deleteNote,
  linkNoteProject,
  removeNoteTag,
  setNoteCategory,
  toggleNoteFavorite,
} from "@/lib/actions/notes";
import type { NoteLinks } from "@/lib/data/notes";
import { NoteForm } from "@/components/notes/note-form";
import { CategoryPicker } from "@/components/categories/category-picker";
import { MarkdownBody } from "@/components/editor/markdown-body";
import { Button, IconButton } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/form";
import { Badge } from "@/components/ui/status";
import { useToast } from "@/components/ui/toast";
import { formatDateTime, parseTags } from "@/lib/utils";
import type { Category, Note } from "@/types/models";

/**
 * View and edit in the same place. The body only changes through the form's Save
 * button; the sidebar holds the single-field mutations (favourite, category,
 * project, tags) that each write themselves immediately through their own action.
 *
 * `note.html` is kept in the payload so an untouched body round-trips unchanged.
 * Nothing renders it — the markdown is read through `MarkdownBody`.
 */

export function NoteDetail({
  ownerId,
  note: initialNote,
  categories,
  projects,
  links,
}: {
  ownerId: string;
  note: Note;
  categories: Category[];
  projects: Array<{ id: string; title: string }>;
  links: NoteLinks;
}) {
  const { notify } = useToast();
  const [note, setNote] = useState<Note>(initialNote);
  const [mode, setMode] = useState<"view" | "edit">("view");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tagDraft, setTagDraft] = useState("");
  const [tagError, setTagError] = useState<string | null>(null);

  const categoryName = note.categoryId
    ? categories.find((category) => category.id === note.categoryId)?.name
    : undefined;
  const linkedProject = links.project
    ? projects.find((project) => project.id === links.project?.id) ?? links.project
    : null;

  async function toggleFavorite() {
    setBusy(true);
    const result = await toggleNoteFavorite(note.id);
    setBusy(false);
    if (result.ok && result.data) {
      setNote((current) => ({ ...current, favorite: result.data!.favorite }));
      notify("success", result.data.favorite ? "Marked as favourite" : "Removed from favourites");
    } else if (!result.ok) {
      notify("error", "Change not saved", result.error);
    }
  }

  async function changeCategory(categoryId: string) {
    setBusy(true);
    const previous = note.categoryId;
    setNote((current) => ({ ...current, categoryId: categoryId || null }));
    const result = await setNoteCategory(note.id, categoryId || null);
    setBusy(false);
    if (!result.ok) {
      setNote((current) => ({ ...current, categoryId: previous }));
      notify("error", "Category not saved", result.error);
      return;
    }
    notify("success", categoryId ? "Category set" : "Category cleared");
  }

  async function changeProject(projectId: string) {
    setBusy(true);
    const previous = note.projectId;
    setNote((current) => ({ ...current, projectId: projectId || null }));
    const result = await linkNoteProject(note.id, projectId || null);
    setBusy(false);
    if (!result.ok) {
      setNote((current) => ({ ...current, projectId: previous }));
      notify("error", "Project not linked", result.error);
      return;
    }
    notify("success", projectId ? "Project linked" : "Project unlinked");
  }

  async function submitTag(event: React.FormEvent) {
    event.preventDefault();
    const [tag] = parseTags(tagDraft);
    if (!tag) {
      setTagError("Write a tag first.");
      return;
    }
    if (note.tags.includes(tag)) {
      setTagError(`#${tag} is already on this note.`);
      return;
    }

    setBusy(true);
    setTagError(null);
    const result = await addNoteTag(note.id, tag);
    setBusy(false);
    if (result.ok && result.data) {
      setNote((current) => ({ ...current, tags: result.data!.tags }));
      setTagDraft("");
    } else if (!result.ok) {
      setTagError(result.error);
    }
  }

  async function dropTag(tag: string) {
    setBusy(true);
    const result = await removeNoteTag(note.id, tag);
    setBusy(false);
    if (result.ok && result.data) setNote((current) => ({ ...current, tags: result.data!.tags }));
    else if (!result.ok) notify("error", "Tag not removed", result.error);
  }

  async function confirmRemove() {
    setBusy(true);
    const form = new FormData();
    form.set("noteId", note.id);
    const result = await deleteNote(form);
    setBusy(false);
    setConfirmDelete(false);
    // deleteNote redirects on success; this only runs if it could not.
    if (!result.ok) notify("error", "Note not deleted", result.error);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <article className="min-w-0">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="eyebrow">
              {categoryName ?? "Uncategorised"} · {formatDateTime(note.updatedAt)}
            </p>
            <h1 className="mt-2 font-display text-3xl leading-tight text-foreground sm:text-4xl">
              {note.title}
            </h1>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <IconButton
              label={note.favorite ? "Remove from favourites" : "Mark as favourite"}
              onClick={toggleFavorite}
              disabled={busy}
              variant={note.favorite ? "secondary" : "ghost"}
            >
              <Star className={`size-4 ${note.favorite ? "text-accent" : ""}`} aria-hidden />
            </IconButton>
            <IconButton
              label={mode === "edit" ? "Finish editing" : "Edit this note"}
              onClick={() => setMode((current) => (current === "edit" ? "view" : "edit"))}
              variant="secondary"
            >
              {mode === "edit" ? (
                <FileText className="size-4" aria-hidden />
              ) : (
                <Pencil className="size-4" aria-hidden />
              )}
            </IconButton>
            <IconButton label="Delete this note" onClick={() => setConfirmDelete(true)}>
              <Trash2 className="size-4 text-danger" aria-hidden />
            </IconButton>
          </div>
        </div>

        <div className="mt-6">
          {mode === "edit" ? (
            <NoteForm
              ownerId={ownerId}
              note={note}
              categories={categories}
              projects={projects}
              cancelHref={`/dashboard/notes/${note.id}`}
            />
          ) : note.markdown.trim() ? (
            <MarkdownBody source={note.markdown} />
          ) : (
            <p className="rounded-md border border-dashed border-border px-4 py-8 text-center text-sm text-foreground-muted">
              Nothing written yet. Use edit to add the body.
            </p>
          )}
        </div>
      </article>

      <aside className="flex flex-col gap-5">
        <section className="rounded-md border border-border bg-surface p-4">
          <h2 className="text-sm font-medium text-foreground">Quick changes</h2>
          <p className="mt-1 text-xs text-foreground-subtle">
            These save on their own. The body needs the Save button.
          </p>

          <div className="mt-4 flex flex-col gap-4">
            <CategoryPicker
              ownerId={ownerId}
              kind="note"
              value={note.categoryId ?? ""}
              onChange={changeCategory}
              categories={categories}
            />

            <Select
              label="Linked project"
              value={note.projectId ?? ""}
              options={[
                { value: "", label: "No project" },
                ...projects.map((project) => ({ value: project.id, label: project.title })),
              ]}
              onChange={(event) => changeProject(event.target.value)}
            />

            <form onSubmit={submitTag} className="flex flex-col gap-2">
              <Input
                label="Add tag"
                value={tagDraft}
                autoComplete="off"
                placeholder="caching"
                error={tagError ?? undefined}
                onChange={(event) => setTagDraft(event.target.value)}
              />
              <Button type="submit" variant="secondary" size="sm" isPending={busy}>
                Add tag
              </Button>
            </form>

            {note.tags.length > 0 ? (
              <ul className="flex flex-wrap gap-1.5" aria-label="Tags">
                {note.tags.map((tag) => (
                  <li key={tag}>
                    <button
                      type="button"
                      onClick={() => dropTag(tag)}
                      disabled={busy}
                      aria-label={`Remove tag ${tag}`}
                      className="inline-flex items-center gap-1 rounded-sm border border-border bg-surface-elevated px-2 py-0.5 font-mono text-xs text-foreground-muted hover:border-danger/50 hover:text-danger"
                    >
                      #{tag}
                      <Unlink className="size-3" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-foreground-subtle">No tags yet.</p>
            )}
          </div>
        </section>

        <section className="rounded-md border border-border bg-surface p-4">
          <h2 className="text-sm font-medium text-foreground">Linked</h2>

          {linkedProject ? (
            <Link
              href={`/dashboard/projects/${linkedProject.id}`}
              className="mt-3 block rounded-sm border border-border px-3 py-2 text-sm text-foreground hover:border-border-strong hover:bg-surface-elevated"
            >
              <span className="eyebrow block text-[10px]">Project</span>
              {linkedProject.title}
            </Link>
          ) : (
            <p className="mt-3 text-xs text-foreground-subtle">No project linked.</p>
          )}

          <h3 className="mt-4 text-xs font-medium tracking-wide text-foreground-muted uppercase">
            Files on tasks that use this note
          </h3>
          {links.files.length > 0 ? (
            <ul className="mt-2 flex flex-col gap-1.5">
              {links.files.map((file) => (
                <li key={file.id}>
                  <Link
                    href={`/dashboard/vault?file=${file.id}`}
                    className="flex items-center gap-2 text-sm text-foreground-muted hover:text-foreground"
                  >
                    <FileText className="size-3.5 shrink-0" aria-hidden />
                    <span className="truncate">{file.name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-xs text-foreground-subtle">
              No files. Attach them to a task that references this note.
            </p>
          )}

          {links.tasks.length > 0 ? (
            <>
              <h3 className="mt-4 text-xs font-medium tracking-wide text-foreground-muted uppercase">
                Tasks
              </h3>
              <ul className="mt-2 flex flex-col gap-1.5">
                {links.tasks.map((task) => (
                  <li key={task.id} className="flex items-center justify-between gap-2">
                    <Link
                      href={`/dashboard/tasks/${task.id}`}
                      className="min-w-0 truncate text-sm text-foreground-muted hover:text-foreground"
                    >
                      {task.title}
                    </Link>
                    <Badge tone="neutral">{task.status}</Badge>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </section>

        <p className="text-xs text-foreground-subtle">
          Created {formatDateTime(note.createdAt)}
        </p>
      </aside>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete this note?"
        confirmLabel="Delete note"
        isPending={busy}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={confirmRemove}
        body={
          <p>
            “{note.title}” and its body are removed permanently. There is no trash. Files and tasks
            stay where they are; only this note disappears, and you go back to the notes list.
          </p>
        }
      />
    </div>
  );
}
