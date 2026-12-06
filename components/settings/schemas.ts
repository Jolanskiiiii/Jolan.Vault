import { z } from "zod";
import { categoryInputSchema, settingsInputSchema } from "@/lib/validation/entities";

/**
 * `lib/validation/entities.ts` has no profile schema, and creating new files in
 * that module is off-limits, so the narrow rules the profile form needs live
 * here and are imported by both the client form and `lib/actions/settings.ts`.
 * Everything else reuses the shapes already declared in `entities.ts`.
 */
export const profileInputSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(1, "A display name is required")
    .max(60, "Keep the display name under 60 characters"),
  photoURL: z.preprocess(
    (value) => String(value ?? "").trim() || undefined,
    z
      .url({ message: "Use a full image URL starting with https://" })
      .max(500, "That image URL is too long")
      .optional(),
  ),
});

export type ProfileInput = z.infer<typeof profileInputSchema>;

export const appearanceInputSchema = z.object({
  theme: settingsInputSchema.shape.theme,
  sidebarCollapsed: settingsInputSchema.shape.sidebarCollapsed,
});

export const quotaInputSchema = z.object({
  storageQuotaBytes: settingsInputSchema.shape.storageQuotaBytes,
});

/**
 * `kind` is not part of the form: the section it is opened from fixes it, and a
 * client-editable kind would let a rename silently move a category between groups.
 * The blank colour is allowed here because both actions map "" to "no colour",
 * so the client must not be stricter than the server.
 */
export const categoryFormSchema = z.object({
  name: categoryInputSchema.shape.name,
  color: z
    .string()
    .trim()
    .max(7)
    .regex(/^$|^#[0-9a-fA-F]{6}$/, "Use a hex colour like #8B7CC9"),
});

export type CategoryFormInput = z.infer<typeof categoryFormSchema>;
