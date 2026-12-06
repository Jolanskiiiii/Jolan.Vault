"use client";

import { useCallback, useEffect, useId, useRef, useState, useTransition } from "react";
import { loadCategories } from "@/lib/actions/categories";
import { cn } from "@/lib/utils";
import type { Category, CategoryKind } from "@/types/models";

/**
 * One category picker for the whole workspace. It is deliberately small — the
 * required props are `ownerId`, `kind`, `value` and `onChange`, plus a `name` so
 * the same control can also ride along in a plain form submit.
 *
 * When the calling page already rendered the list it can pass `categories` and no
 * request happens. Otherwise the options are read through the server action,
 * which resolves the owner from the session rather than from the id handed up.
 */

export type CategoryOption = Pick<Category, "id" | "name" | "color">;

type PickerStatus = "idle" | "loading" | "ready" | "failed";

const CONTROL =
  "w-full rounded-sm border bg-surface px-3 text-sm text-foreground transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 disabled:opacity-50";

export function CategoryPicker({
  ownerId,
  kind,
  value,
  onChange,
  categories,
  name = "categoryId",
  label = "Category",
  hint,
  error,
  required = false,
  disabled = false,
  includeEmpty = true,
  emptyLabel = "No category",
  className,
}: {
  ownerId: string;
  kind: CategoryKind;
  /** Selected category id, or "" for uncategorised. */
  value: string;
  onChange: (categoryId: string) => void;
  /** Pre-rendered options; omit to let the picker read them itself. */
  categories?: CategoryOption[];
  name?: string;
  label?: string;
  hint?: string;
  error?: string;
  required?: boolean;
  disabled?: boolean;
  includeEmpty?: boolean;
  emptyLabel?: string;
  className?: string;
}) {
  const fieldId = useId();
  const [fetched, setFetched] = useState<CategoryOption[]>([]);
  const [fetchStatus, setFetchStatus] = useState<PickerStatus>(categories ? "ready" : "idle");
  const [isPending, startTransition] = useTransition();

  // A caller that already rendered the list owns the options; the picker only
  // keeps what it read itself.
  const options = categories ?? fetched;
  const status: PickerStatus = categories ? "ready" : fetchStatus;

  const requested = useRef(`${ownerId}:${kind}`);

  const load = useCallback(() => {
    startTransition(async () => {
      setFetchStatus("loading");
      const result = await loadCategories(ownerId, kind);
      if (result.ok) {
        setFetched(result.data.map((row) => ({ id: row.id, name: row.name, color: row.color })));
        setFetchStatus("ready");
      } else {
        setFetchStatus("failed");
      }
    });
  }, [ownerId, kind]);

  useEffect(() => {
    if (categories) return;
    // One read per owner+kind for the life of the mounted control.
    if (requested.current === `${ownerId}:${kind}` && fetchStatus !== "idle") return;
    requested.current = `${ownerId}:${kind}`;
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categories, ownerId, kind, fetchStatus]);

  const describedBy = error
    ? `${fieldId}-error`
    : status === "failed"
      ? `${fieldId}-notice`
      : hint
        ? `${fieldId}-hint`
        : undefined;

  const selectId = `${fieldId}-select`;

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={selectId} className="text-xs font-medium tracking-wide text-foreground-muted">
        {label}
        {required ? <span className="ml-1 text-danger">*</span> : null}
      </label>

      <select
        id={selectId}
        name={name}
        value={value}
        disabled={disabled || status === "loading" || isPending}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        onChange={(event) => onChange(event.target.value)}
        className={cn(CONTROL, "h-10", error ? "border-danger" : "border-border", className)}
      >
        {includeEmpty ? <option value="">{emptyLabel}</option> : null}
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.name}
          </option>
        ))}
        {status === "loading" ? <option disabled>Loading categories…</option> : null}
      </select>

      {status === "failed" ? (
        <p id={`${fieldId}-notice`} className="flex items-center gap-2 text-xs text-danger">
          <span>The category list could not be read.</span>
          <button
            type="button"
            onClick={load}
            className="rounded-sm underline underline-offset-2 hover:text-foreground"
          >
            Try again
          </button>
        </p>
      ) : null}

      {hint && status !== "failed" && !error ? (
        <p id={`${fieldId}-hint`} className="text-xs text-foreground-subtle">
          {hint}
        </p>
      ) : null}

      {error ? (
        <p id={`${fieldId}-error`} role="alert" className="text-xs text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
