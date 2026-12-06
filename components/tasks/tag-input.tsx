"use client";

import { useState, type KeyboardEvent } from "react";
import { X } from "lucide-react";
import { cn, parseTags } from "@/lib/utils";

/**
 * Shared by both module forms. Tags are committed on Enter, comma or blur rather
 * than on every keystroke, so typing "sso" never becomes three chips. The value
 * is normalised through `parseTags`, which is the same de-duplication the server
 * applies, so what is shown is what gets stored.
 */
export function TagInput({
  label,
  value,
  onChange,
  id,
  hint,
  error,
  suggestions = [],
  placeholder = "Type a tag, press Enter",
  max = 24,
}: {
  label: string;
  value: string[];
  onChange: (next: string[]) => void;
  id: string;
  hint?: string;
  error?: string;
  suggestions?: string[];
  placeholder?: string;
  max?: number;
}) {
  const [draft, setDraft] = useState("");
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  const listId = `${id}-suggestions`;

  function commit(raw: string) {
    const added = parseTags(raw);
    if (!added.length) return;
    const next = parseTags([...value, ...added]).slice(0, max);
    onChange(next);
    setDraft("");
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === "," ) {
      event.preventDefault();
      commit(draft);
      return;
    }
    if (event.key === "Backspace" && !draft && value.length) {
      event.preventDefault();
      onChange(value.slice(0, -1));
    }
  }

  function remove(tag: string) {
    onChange(value.filter((entry) => entry !== tag));
  }

  const unclaimed = suggestions.filter((tag) => !value.includes(tag)).slice(0, 8);

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-xs font-medium tracking-wide text-foreground-muted">
        {label}
      </label>

      <div aria-describedby={describedBy}>
        <div
          className={cn(
            "flex flex-wrap items-center gap-1.5 rounded-sm border bg-surface p-1.5 transition-colors duration-150 focus-within:border-border-strong",
            error ? "border-danger" : "border-border",
          )}
        >
          {value.map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center gap-1 rounded-sm border border-border bg-surface-elevated px-2 py-0.5 text-xs text-foreground-muted"
            >
              {tag}
              <button
                type="button"
                onClick={() => remove(tag)}
                aria-label={`Remove tag ${tag}`}
                className="rounded-sm p-0.5 text-foreground-subtle transition-colors duration-150 hover:text-danger focus-visible:outline-2 focus-visible:outline-offset-1"
              >
                <X className="size-3" />
              </button>
            </span>
          ))}

          <input
            id={id}
            value={draft}
            list={unclaimed.length ? listId : undefined}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={onKeyDown}
            onBlur={() => commit(draft)}
            placeholder={value.length ? "" : placeholder}
            aria-invalid={error ? true : undefined}
            className="min-w-[8rem] flex-1 border-0 bg-transparent px-1.5 py-1 text-sm text-foreground placeholder:text-foreground-subtle focus:outline-none"
          />
        </div>

        {unclaimed.length ? (
          <datalist id={listId}>
            {unclaimed.map((tag) => (
              <option key={tag} value={tag} />
            ))}
          </datalist>
        ) : null}
      </div>

      {value.length >= max ? (
        <p className="text-xs text-warning">Tag limit reached ({max}).</p>
      ) : null}
      {hint && !error ? (
        <p id={`${id}-hint`} className="text-xs text-foreground-subtle">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
