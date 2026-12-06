import "server-only";

import { ZodError } from "zod";
import { NotFoundError } from "@/lib/data/firestore";
import { UnauthorizedError } from "@/lib/auth/dal";
import { FirebaseConfigError } from "@/lib/firebase/admin";

export type FieldErrors = Record<string, string[]>;

export type ActionResult<T = undefined> =
  | ({ ok: true } & (T extends undefined ? { data?: undefined } : { data: T }))
  | { ok: false; error: string; fieldErrors?: FieldErrors };

export function ok(): ActionResult<undefined>;
export function ok<T>(data: T): ActionResult<T>;
export function ok<T>(data?: T): ActionResult<T | undefined> {
  return { ok: true, data } as ActionResult<T | undefined>;
}

export function fail(error: string, fieldErrors?: FieldErrors): ActionResult<never> {
  return { ok: false, error, ...(fieldErrors ? { fieldErrors } : {}) } as ActionResult<never>;
}

/**
 * One place that decides what a client may learn when an action throws. Known
 * domain errors keep their message; anything else becomes a generic line while
 * the real cause stays in the server log.
 */
export async function guard<T>(fn: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return fail("Your session expired. Sign in again.", undefined) as ActionResult<T>;
    }
    if (error instanceof NotFoundError) {
      return fail("That item no longer exists.", undefined) as ActionResult<T>;
    }
    if (error instanceof FirebaseConfigError) {
      return fail(
        "The workspace backend is not configured yet. See the setup notes in the README.",
        undefined,
      ) as ActionResult<T>;
    }
    if (error instanceof ZodError) {
      return fail(fixupMessage(error), zodIssues(error)) as ActionResult<T>;
    }
    console.error("[action-failed]", error);
    return fail("Something went wrong saving that change. Try again.", undefined) as ActionResult<T>;
  }
}

function fixupMessage(error: ZodError): string {
  const first = error.issues[0];
  if (!first) return "Some fields need attention.";
  const path = first.path.join(".") || "form";
  return `${path}: ${first.message}`;
}

export function zodIssues(error: ZodError): FieldErrors {
  const fieldErrors: FieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "form";
    (fieldErrors[key] ??= []).push(issue.message);
  }
  return fieldErrors;
}

export function str(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

export function raw(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export function nullableStr(formData: FormData, key: string): string | null {
  return str(formData, key) || null;
}

export function bool(formData: FormData, key: string): boolean {
  const value = formData.get(key);
  return value === "on" || value === "true" || value === "1";
}

export function num(formData: FormData, key: string, fallback = 0): number {
  const value = str(formData, key);
  if (!value) return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function list(formData: FormData, key: string): string[] {
  return formData
    .getAll(key)
    .map((value) => String(value).trim())
    .filter(Boolean);
}

/**
 * Server Actions receive whatever the browser posts, so a date input that is
 * empty arrives as an empty string rather than a missing key.
 */
export function isoDateTime(formData: FormData, key: string): string | null {
  const value = str(formData, key);
  if (!value) return null;
  const date = new Date(value.length === 16 ? `${value}:00` : value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function isActionError(
  result: { ok: boolean } | undefined,
): result is { ok: false; error: string; fieldErrors?: FieldErrors } {
  return result?.ok === false;
}
