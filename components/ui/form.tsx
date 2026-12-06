"use client";

import { useId } from "react";
import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";

const CONTROL =
  "w-full rounded-sm border bg-surface px-3 text-sm text-foreground placeholder:text-foreground-subtle transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 disabled:opacity-50";

function fieldClasses(invalid: boolean, extra?: string) {
  return [CONTROL, invalid ? "border-danger" : "border-border", extra].filter(Boolean).join(" ");
}

function FieldShell({
  id,
  label,
  hint,
  error,
  required,
  children,
}: {
  id: string;
  label: string;
  hint?: ReactNode;
  error?: string;
  required?: boolean;
  children: ReactNode;
}) {
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-xs font-medium tracking-wide text-foreground-muted">
        {label}
        {required ? <span className="ml-1 text-danger">*</span> : null}
      </label>
      <div aria-describedby={describedBy}>{children}</div>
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

type BaseFieldProps = {
  label: string;
  hint?: ReactNode;
  error?: string;
};

type InputProps = BaseFieldProps &
  InputHTMLAttributes<HTMLInputElement> & { controlRef?: React.Ref<HTMLInputElement> };

export function Input({
  label,
  hint,
  error,
  required,
  className,
  id,
  controlRef,
  ...rest
}: InputProps) {
  const generated = useId();
  const fieldId = id ?? generated;

  return (
    <FieldShell
      id={fieldId}
      label={label}
      hint={hint}
      error={error}
      required={required}
    >
      <input
        id={fieldId}
        ref={controlRef}
        required={required}
        aria-invalid={error ? true : undefined}
        className={fieldClasses(Boolean(error), className)}
        {...rest}
      />
    </FieldShell>
  );
}

type TextareaProps = BaseFieldProps &
  TextareaHTMLAttributes<HTMLTextAreaElement> & {
    controlRef?: React.Ref<HTMLTextAreaElement>;
  };

export function Textarea({
  label,
  hint,
  error,
  required,
  className,
  id,
  controlRef,
  rows = 4,
  ...rest
}: TextareaProps) {
  const generated = useId();
  const fieldId = id ?? generated;

  return (
    <FieldShell id={fieldId} label={label} hint={hint} error={error} required={required}>
      <textarea
        id={fieldId}
        ref={controlRef}
        rows={rows}
        required={required}
        aria-invalid={error ? true : undefined}
        className={fieldClasses(Boolean(error), className)}
        {...rest}
      />
    </FieldShell>
  );
}

type SelectProps = BaseFieldProps &
  SelectHTMLAttributes<HTMLSelectElement> & {
    options: Array<{ value: string; label: string }>;
    controlRef?: React.Ref<HTMLSelectElement>;
  };

export function Select({
  label,
  hint,
  error,
  required,
  options,
  className,
  id,
  controlRef,
  ...rest
}: SelectProps) {
  const generated = useId();
  const fieldId = id ?? generated;

  return (
    <FieldShell id={fieldId} label={label} hint={hint} error={error} required={required}>
      <select
        id={fieldId}
        ref={controlRef}
        required={required}
        aria-invalid={error ? true : undefined}
        className={fieldClasses(Boolean(error), className)}
        {...rest}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </FieldShell>
  );
}

type CheckboxProps = {
  label: ReactNode;
  hint?: ReactNode;
  id?: string;
  className?: string;
} & InputHTMLAttributes<HTMLInputElement>;

export function Checkbox({ label, hint, id, className, ...rest }: CheckboxProps) {
  const generated = useId();
  const fieldId = id ?? generated;

  return (
    <div className={["flex items-start gap-2.5", className].filter(Boolean).join(" ")}>
      <input
        id={fieldId}
        type="checkbox"
        className="mt-0.5 size-4 shrink-0 rounded-sm border border-border bg-surface accent-[var(--accent)]"
        {...rest}
      />
      <div className="text-sm">
        <label htmlFor={fieldId} className="text-foreground">
          {label}
        </label>
        {hint ? <p className="mt-0.5 text-xs text-foreground-subtle">{hint}</p> : null}
      </div>
    </div>
  );
}
