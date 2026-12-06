import type { FieldPath, FieldValues, UseFormSetError } from "react-hook-form";

/** The shape `lib/actions/kit.ts` puts in `ActionResult.fieldErrors`. */
export type ServerFieldErrors = Record<string, string[]>;

/**
 * Server-side zod issues are keyed by path (`skills.2.name`), which is exactly
 * how react-hook-form addresses fields, so the failures can be handed straight
 * back to the form instead of being flattened into one banner.
 */
export function applyFieldErrors<T extends FieldValues>(
  fieldErrors: ServerFieldErrors | undefined,
  setError: UseFormSetError<T>,
): number {
  if (!fieldErrors) return 0;

  let applied = 0;
  for (const [path, messages] of Object.entries(fieldErrors)) {
    const message = messages[0];
    if (!message) continue;
    setError(path as FieldPath<T>, { message });
    applied += 1;
  }
  return applied;
}

/**
 * Flat FormData the server actions can read with the `kit` helpers:
 * primitive arrays repeat their key (`list()`), object arrays are indexed
 * (`key.0.field`, read back by `rows()` in `lib/actions/site-content.ts`).
 */
export function valuesToFormData(values: Record<string, unknown>): FormData {
  const formData = new FormData();

  for (const [key, value] of Object.entries(values)) {
    if (value === null || value === undefined) continue;

    if (Array.isArray(value)) {
      value.forEach((entry, index) => {
        if (entry === null || entry === undefined) return;

        if (typeof entry === "object") {
          for (const [field, nested] of Object.entries(entry as Record<string, unknown>)) {
            if (nested === null || nested === undefined || nested === "") continue;
            formData.append(`${key}.${index}.${field}`, String(nested));
          }
          return;
        }

        formData.append(key, String(entry));
      });
      continue;
    }

    formData.set(key, String(value));
  }

  return formData;
}
