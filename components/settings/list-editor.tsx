"use client";

import { useId } from "react";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { Button, IconButton } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/form";
import { cn } from "@/lib/utils";

/**
 * Repeatable editor for the plain string arrays in `siteContent` (biography
 * paragraphs, interests, career goals). The values are held by react-hook-form
 * and handed back through `onChange`; nothing here keeps a second copy of state.
 */
export function StringListEditor({
  title,
  hint,
  values,
  onChange,
  max,
  multiline = false,
  placeholder,
  error,
  addLabel = "Add item",
  rowLabel = "Item",
}: {
  title: string;
  hint?: string;
  values: string[];
  onChange: (next: string[]) => void;
  max: number;
  multiline?: boolean;
  placeholder?: string;
  error?: string;
  addLabel?: string;
  rowLabel?: string;
}) {
  const groupId = useId();

  function update(index: number, value: string) {
    onChange(values.map((entry, position) => (position === index ? value : entry)));
  }

  function move(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= values.length) return;
    const next = [...values];
    const moved = next[index];
    const replaced = next[target];
    if (moved === undefined || replaced === undefined) return;
    next[index] = replaced;
    next[target] = moved;
    onChange(next);
  }

  function remove(index: number) {
    onChange(values.filter((_, position) => position !== index));
  }

  const atLimit = values.length >= max;

  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-medium text-foreground">{title}</legend>
      {hint ? <p className="text-xs text-foreground-muted">{hint}</p> : null}

      {values.length === 0 ? (
        <p className="rounded-sm border border-dashed border-border px-3 py-3 text-xs text-foreground-subtle">
          Nothing here yet. An empty list publishes as an empty section, not a placeholder.
        </p>
      ) : null}

      <ul className="space-y-3">
        {values.map((value, index) => {
          const fieldId = `${groupId}-${index}`;
          const labelled = `${rowLabel} ${index + 1} of ${values.length}`;

          return (
            <li key={fieldId} className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                {multiline ? (
                  <Textarea
                    id={fieldId}
                    label={labelled}
                    rows={3}
                    value={value}
                    placeholder={placeholder}
                    onChange={(event) => update(index, event.target.value)}
                  />
                ) : (
                  <Input
                    id={fieldId}
                    label={labelled}
                    value={value}
                    placeholder={placeholder}
                    maxLength={200}
                    onChange={(event) => update(index, event.target.value)}
                  />
                )}
              </div>
              <div className="flex shrink-0 flex-col gap-1 pt-6">
                <IconButton
                  label={`Move ${rowLabel.toLowerCase()} ${index + 1} up`}
                  disabled={index === 0}
                  onClick={() => move(index, -1)}
                  className="size-8 disabled:opacity-35"
                >
                  <ArrowUp className="size-3.5" />
                </IconButton>
                <IconButton
                  label={`Move ${rowLabel.toLowerCase()} ${index + 1} down`}
                  disabled={index === values.length - 1}
                  onClick={() => move(index, 1)}
                  className="size-8 disabled:opacity-35"
                >
                  <ArrowDown className="size-3.5" />
                </IconButton>
                <IconButton
                  label={`Remove ${rowLabel.toLowerCase()} ${index + 1}`}
                  variant="ghost"
                  onClick={() => remove(index)}
                  className="size-8 hover:text-danger"
                >
                  <X className="size-3.5" />
                </IconButton>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="secondary"
          size="sm"
          disabled={atLimit}
          onClick={() => onChange([...values, ""])}
        >
          <Plus className="size-3.5" />
          {addLabel}
        </Button>
        <p className={cn("text-xs", atLimit ? "text-warning" : "text-foreground-subtle")}>
          {values.length} of {max} allowed
        </p>
      </div>

      {error ? (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
