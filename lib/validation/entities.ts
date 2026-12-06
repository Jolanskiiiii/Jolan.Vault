import { z } from "zod";
import {
  CATEGORY_KINDS,
  CODE_LANGUAGES,
  CONTACT_STATUSES,
  PROJECT_STATUSES,
  RESOURCE_STATUSES,
  TASK_PRIORITIES,
  TASK_STATUSES,
} from "@/types/models";

const text = (max: number) => z.string().trim().max(max);
const required = (label: string, max = 120) =>
  z.string().trim().min(1, `${label} is required`).max(max, `${label} is too long`);

/** An unchecked optional reference: the form sends "", the record stores null. */
const idRef = z.preprocess((value) => (value ? String(value) : null), z.string().nullish());
const hexColor = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "Use a hex colour like #8B7CC9")
  .nullable();

const optionalUrl = (label: string) =>
  z.preprocess(
    (value) => (String(value ?? "").trim() || undefined),
    z.url({ message: `${label} must be a full URL starting with https://` }).max(500).optional(),
  );

const isoInstant = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/, "Expected a date and time");

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected a date like 2026-01-31");

/**
 * A checkbox arrives as "on" or as nothing, and a switch may post "true"/"false".
 * Plain boolean coercion turns the string "false" into true, which for
 * `publishedToPortfolio` means an unpublished project going live.
 */
const formBool = z.preprocess(
  (value) => value !== false && value !== "false" && value !== "0" && Boolean(value),
  z.boolean(),
);

const tagList = z.preprocess(
  (value) =>
    (Array.isArray(value) ? value : String(value ?? "").split(","))
      .map((entry) => String(entry).trim().toLowerCase())
      .filter((entry) => entry.length > 0),
  z.array(z.string().min(1).max(32)).max(24),
);

const stringList = (max: number) =>
  z.preprocess(
    (value) => (Array.isArray(value) ? value.filter((entry) => String(entry).trim()) : []),
    z.array(z.string().trim().min(1).max(200)).max(max),
  );

export const folderInputSchema = z.object({
  name: required("Folder name", 80),
  parentId: idRef,
  description: text(500),
  accent: hexColor.nullish(),
});

export const fileInputSchema = z.object({
  name: required("File name", 200),
  storagePath: required("Storage path", 1000),
  contentType: text(160),
  sizeBytes: z.coerce.number().int().min(0).max(250 * 1024 * 1024),
  checksum: z.string().length(64).nullish(),
  folderId: idRef,
  tags: tagList,
  description: text(1000),
  favorite: formBool,
  archived: formBool,
});

export const projectInputSchema = z.object({
  title: required("Title", 120),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and single hyphens")
    .max(80),
  summary: text(280),
  body: text(60_000),
  status: z.enum(PROJECT_STATUSES),
  category: text(60).nullish(),
  technologies: tagList,
  coverImagePath: z.string().max(1000).nullish(),
  repositoryUrl: optionalUrl("Repository link").nullish(),
  demoUrl: optionalUrl("Demo link").nullish(),
  featured: formBool,
  publishedToPortfolio: formBool,
  sortOrder: z.coerce.number().int().min(0).max(9999),
});

export const taskInputSchema = z.object({
  projectId: idRef,
  parentTaskId: idRef,
  title: required("Title", 160),
  description: text(4000),
  status: z.enum(TASK_STATUSES),
  priority: z.enum(TASK_PRIORITIES),
  dueAt: isoInstant.nullish(),
  tags: tagList,
  fileIds: stringList(40),
  noteIds: stringList(40),
  sortOrder: z.coerce.number().int().min(0).max(9999),
});

export const noteInputSchema = z.object({
  title: required("Title", 160),
  html: text(120_000),
  markdown: text(120_000),
  categoryId: idRef,
  projectId: idRef,
  tags: tagList,
  favorite: formBool,
});

export const journalInputSchema = z.object({
  entryDate: day,
  title: text(160),
  html: text(120_000),
  markdown: text(120_000),
  tags: tagList,
  mood: text(40).nullish(),
});

export const resourceInputSchema = z.object({
  title: required("Title", 160),
  url: optionalUrl("Link").nullish(),
  fileId: idRef,
  categoryId: idRef,
  summary: text(500),
  status: z.enum(RESOURCE_STATUSES),
  tags: tagList,
  favorite: formBool,
  startedAt: isoInstant.nullish(),
  completedAt: isoInstant.nullish(),
});

export const snippetInputSchema = z.object({
  title: required("Title", 160),
  code: z.string().min(1, "Add some code").max(40_000, "Snippets stay under 40k characters"),
  language: z.enum(CODE_LANGUAGES),
  description: text(1000),
  categoryId: idRef,
  tags: tagList,
  favorite: formBool,
});

export const eventInputSchema = z.object({
  title: required("Title", 160),
  description: text(4000),
  startAt: isoInstant,
  endAt: isoInstant,
  allDay: formBool,
  categoryId: idRef,
  projectId: idRef,
  taskId: idRef,
  location: text(200),
  reminderMinutes: z.coerce.number().int().min(0).max(43_200).nullish(),
});

export const categoryInputSchema = z.object({
  kind: z.enum(CATEGORY_KINDS),
  name: required("Name", 60),
  color: hexColor.nullish(),
  sortOrder: z.coerce.number().int().min(0).max(9999),
});

export const settingsInputSchema = z.object({
  theme: z.enum(["dark", "light", "system"]),
  sidebarCollapsed: formBool,
  storageQuotaBytes: z.coerce
    .number()
    .int()
    .min(1024 * 1024)
    .max(1024 ** 3 * 1024),
});

export const contactInputSchema = z.object({
  name: required("Your name", 80),
  email: z.email("Enter a valid email address"),
  subject: text(120),
  message: z.string().trim().min(20, "Tell me a little more (20 characters minimum)").max(4000),
});

export const siteContentInputSchema = z.object({
  headline: required("Headline", 120),
  introduction: required("Introduction", 400),
  biography: stringList(12),
  interests: stringList(24),
  careerGoals: stringList(12),
  achievements: z
    .array(
      z.object({
        title: required("Achievement", 120),
        detail: text(500),
        period: text(60),
        link: optionalUrl("Achievement link").nullish(),
      }),
    )
    .max(40),
  education: z
    .array(
      z.object({
        institution: required("Institution", 120),
        credential: text(120),
        period: text(60),
        detail: text(500),
      }),
    )
    .max(20),
  skills: z
    .array(
      z.object({
        name: required("Skill", 60),
        group: text(60),
        level: z.coerce.number().int().min(0).max(100),
      }),
    )
    .max(60),
  socialLinks: z
    .array(
      z.object({
        label: required("Label", 40),
        url: z.url({ message: "Social links must be full URLs" }).max(500),
      }),
    )
    .max(12),
  profileImagePath: z.string().max(1000).nullish(),
});

export const messageStatusSchema = z.enum(CONTACT_STATUSES);

export type FolderInput = z.infer<typeof folderInputSchema>;
export type FileInput = z.infer<typeof fileInputSchema>;
export type ProjectInput = z.infer<typeof projectInputSchema>;
export type TaskInput = z.infer<typeof taskInputSchema>;
export type NoteInput = z.infer<typeof noteInputSchema>;
export type JournalInput = z.infer<typeof journalInputSchema>;
export type ResourceInput = z.infer<typeof resourceInputSchema>;
export type SnippetInput = z.infer<typeof snippetInputSchema>;
export type EventInput = z.infer<typeof eventInputSchema>;
export type CategoryInput = z.infer<typeof categoryInputSchema>;
export type SettingsInput = z.infer<typeof settingsInputSchema>;
export type ContactInput = z.infer<typeof contactInputSchema>;
export type SiteContentInput = z.infer<typeof siteContentInputSchema>;
