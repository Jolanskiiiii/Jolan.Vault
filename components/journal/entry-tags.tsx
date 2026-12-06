"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { addEntryTag, removeEntryTag } from "@/lib/actions/journal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { parseTags } from "@/lib/utils";

/**
 * Tag chips that write themselves, for a day that is already stored. The full
 * tags field lives in the entry form; this is the quick path from the view.
 */
export function EntryTags({ entryId, tags }: { entryId: string; tags: string[] }) {
  const { notify } = useToast();
  const [value, setValue] = useState(tags);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function add(event: React.FormEvent) {
    event.preventDefault();
    const [tag] = parseTags(draft);
    if (!tag) {
      setError("Write a tag first.");
      return;
    }
    if (value.includes(tag)) {
      setError(`#${tag} is already on this entry.`);
      return;
    }

    setBusy(true);
    setError(null);
    const result = await addEntryTag(entryId, tag);
    setBusy(false);

    if (result.ok && result.data) {
      setValue(result.data.tags);
      setDraft("");
    } else if (!result.ok) {
      setError(result.error);
    }
  }

  async function remove(tag: string) {
    setBusy(true);
    setError(null);
    const result = await removeEntryTag(entryId, tag);
    setBusy(false);

    if (result.ok && result.data) setValue(result.data.tags);
    else if (!result.ok) notify("error", "Tag not removed", result.error);
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-1.5" aria-label="Tags on this entry">
        {value.length === 0 ? (
          <span className="text-xs text-foreground-subtle">No tags on this day.</span>
        ) : null}
        {value.map((tag) => (
          <button
            key={tag}
            type="button"
            disabled={busy}
            onClick={() => remove(tag)}
            aria-label={`Remove tag ${tag}`}
            className="inline-flex items-center gap-1 rounded-sm border border-border bg-surface-elevated px-2 py-0.5 font-mono text-xs text-foreground-muted hover:border-danger/50 hover:text-danger"
          >
            #{tag}
            <X className="size-3" aria-hidden />
          </button>
        ))}
      </div>

      <form onSubmit={add} className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <Input
            label="Add a tag"
            value={draft}
            autoComplete="off"
            placeholder="travel"
            error={error ?? undefined}
            onChange={(event) => setDraft(event.target.value)}
          />
        </div>
        <Button type="submit" variant="secondary" size="sm" isPending={busy}>
          <Plus className="size-3.5" aria-hidden />
          Add
        </Button>
      </form>
    </div>
  );
}
