"use client";

import type { Route } from "next";
import { useState, useTransition } from "react";
import Link from "next/link";
import { FileText, Link2, NotebookText, Unlink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { linkFile, linkNote, unlinkFile, unlinkNote } from "@/lib/actions/tasks";

type Result = { ok: boolean; error?: string };
type Choice = { id: string; label: string };

/**
 * Links are stored on the task as id arrays, so linking and unlinking go through
 * `arrayUnion` / `arrayRemove` on the server. The candidate lists are the real
 * collections: an id that no longer resolves is listed as missing with an unlink
 * beside it, because hiding a broken reference is how boards end up lying.
 */
export function TaskLinkManager({
  taskId,
  linkedFiles,
  linkedNotes,
  missingFileIds = [],
  missingNoteIds = [],
  fileChoices,
  noteChoices,
}: {
  taskId: string;
  linkedFiles: Choice[];
  linkedNotes: Choice[];
  missingFileIds?: string[];
  missingNoteIds?: string[];
  fileChoices: Choice[];
  noteChoices: Choice[];
}) {
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Linker
        kind="file"
        icon={FileText}
        title="Files"
        description="Vault records this task depends on."
        taskId={taskId}
        linked={linkedFiles}
        missing={missingFileIds}
        choices={fileChoices}
        link={linkFile}
        unlink={unlinkFile}
        hrefFor={(id) => `/dashboard/vault/${id}`}
      />
      <Linker
        kind="note"
        icon={NotebookText}
        title="Notes"
        description="Working knowledge kept beside this task."
        taskId={taskId}
        linked={linkedNotes}
        missing={missingNoteIds}
        choices={noteChoices}
        link={linkNote}
        unlink={unlinkNote}
        hrefFor={(id) => `/dashboard/notes/${id}`}
      />
    </div>
  );
}

function Linker({
  kind,
  icon: Icon,
  title,
  description,
  taskId,
  linked,
  missing,
  choices,
  link,
  unlink,
  hrefFor,
}: {
  kind: "file" | "note";
  icon: typeof FileText;
  title: string;
  description: string;
  taskId: string;
  linked: Choice[];
  missing: string[];
  choices: Choice[];
  link: (formData: FormData) => Promise<Result>;
  unlink: (formData: FormData) => Promise<Result>;
  hrefFor: (id: string) => string;
}) {
  const [selected, setSelected] = useState("");
  const [isPending, startTransition] = useTransition();
  const { notify } = useToast();

  const linkedIds = new Set(linked.map((item) => item.id));
  const available = choices.filter((choice) => !linkedIds.has(choice.id));
  const field = kind === "file" ? "fileId" : "noteId";

  function run(action: (formData: FormData) => Promise<Result>, recordId: string, verb: string) {
    const formData = new FormData();
    formData.set("taskId", taskId);
    formData.set(field, recordId);

    startTransition(async () => {
      const result = await action(formData);
      if (!result?.ok) {
        notify("error", `Could not ${verb}`, result?.error ?? "That change could not be saved.");
        return;
      }
      setSelected("");
      notify("success", verb === "link" ? "Linked" : "Unlinked", `${title} updated`);
    });
  }

  return (
    <section aria-label={title} className="rounded-md border border-border bg-surface p-4">
      <div className="flex items-center gap-2">
        <Icon className="size-4 text-foreground-subtle" aria-hidden />
        <h3 className="text-sm font-medium text-foreground">{title}</h3>
        <span className="font-mono text-xs text-foreground-muted tabular-nums">{linked.length}</span>
      </div>
      <p className="mt-1 text-xs text-foreground-subtle">{description}</p>

      <ul role="list" className="mt-3 space-y-1.5">
        {linked.length === 0 && missing.length === 0 ? (
          <li className="text-xs text-foreground-subtle">Nothing linked yet.</li>
        ) : null}

        {linked.map((item) => (
          <li key={item.id} className="flex items-center justify-between gap-3">
            <Link
              href={hrefFor(item.id) as Route}
              className="min-w-0 truncate text-sm text-foreground hover:text-accent hover:underline underline-offset-2"
            >
              {item.label}
            </Link>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => run(unlink, item.id, "unlink")}
              disabled={isPending}
            >
              <Unlink className="size-3.5" />
              Unlink
            </Button>
          </li>
        ))}

        {missing.map((id) => (
          <li key={id} className="flex items-center justify-between gap-3">
            <span className="min-w-0 truncate font-mono text-xs text-danger">
              Missing {kind} · {id}
            </span>
            <Button variant="ghost" size="sm" onClick={() => run(unlink, id, "unlink")} disabled={isPending}>
              <Unlink className="size-3.5" />
              Remove link
            </Button>
          </li>
        ))}
      </ul>

      <div className="mt-4 flex items-end gap-2">
        <div className="flex-1">
          <label
            htmlFor={`${kind}-link-${taskId}`}
            className="text-xs font-medium tracking-wide text-foreground-muted"
          >
            {available.length ? `Link another ${kind}` : `No unlinked ${kind}s available`}
          </label>
          <select
            id={`${kind}-link-${taskId}`}
            value={selected}
            disabled={!available.length || isPending}
            onChange={(event) => setSelected(event.target.value)}
            className="mt-1.5 h-9 w-full rounded-sm border border-border bg-surface px-2 text-sm text-foreground transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 disabled:opacity-50"
          >
            <option value="">Choose a {kind}…</option>
            {available.map((choice) => (
              <option key={choice.id} value={choice.id}>
                {choice.label}
              </option>
            ))}
          </select>
        </div>

        <Button
          variant="secondary"
          onClick={() => run(link, selected, "link")}
          disabled={!selected || isPending}
          isPending={isPending}
        >
          <Link2 className="size-4" />
          Link
        </Button>
      </div>
    </section>
  );
}
