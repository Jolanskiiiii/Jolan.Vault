/**
 * Timestamps are stored as UTC ISO-8601 strings rather than Firestore
 * `Timestamp` objects: they sort chronologically as lexicographic strings, and
 * they survive the server-component-to-client-component serialization boundary
 * without a custom transformer on every read.
 */
export type IsoDateString = string;

export const TASK_STATUSES = ["Backlog", "ToDo", "InProgress", "Review", "Completed"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_PRIORITIES = ["Low", "Medium", "High", "Critical"] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const PROJECT_STATUSES = ["Planning", "Active", "OnHold", "Completed", "Archived"] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const RESOURCE_STATUSES = ["ToLearn", "Learning", "Completed", "Archived"] as const;
export type ResourceStatus = (typeof RESOURCE_STATUSES)[number];

export const CATEGORY_KINDS = ["note", "resource", "event", "file", "snippet", "project"] as const;
export type CategoryKind = (typeof CATEGORY_KINDS)[number];

export const CONTACT_STATUSES = ["New", "Read", "Archived"] as const;
export type ContactStatus = (typeof CONTACT_STATUSES)[number];

export const CODE_LANGUAGES = [
  "javascript",
  "typescript",
  "tsx",
  "python",
  "sql",
  "html",
  "css",
  "json",
  "bash",
  "git",
  "yaml",
  "markdown",
] as const;
export type CodeLanguage = (typeof CODE_LANGUAGES)[number];

export type ThemePreference = "dark" | "light" | "system";

export interface BaseRecord {
  id: string;
  ownerId: string;
  createdAt: IsoDateString;
  updatedAt: IsoDateString;
}

export interface OwnerProfile {
  id: string;
  email: string;
  displayName: string;
  photoURL: string | null;
  createdAt: IsoDateString;
  updatedAt: IsoDateString;
}

export interface Folder extends BaseRecord {
  name: string;
  parentId: string | null;
  description: string;
  accent: string | null;
}

export interface FileRecord extends BaseRecord {
  name: string;
  storagePath: string;
  contentType: string;
  sizeBytes: number;
  checksum: string | null;
  folderId: string | null;
  tags: string[];
  description: string;
  favorite: boolean;
  archived: boolean;
  lastAccessedAt: IsoDateString | null;
}

export interface Project extends BaseRecord {
  title: string;
  slug: string;
  summary: string;
  body: string;
  status: ProjectStatus;
  category: string | null;
  technologies: string[];
  coverImagePath: string | null;
  repositoryUrl: string | null;
  demoUrl: string | null;
  featured: boolean;
  publishedToPortfolio: boolean;
  sortOrder: number;
}

export interface Task extends BaseRecord {
  projectId: string | null;
  parentTaskId: string | null;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueAt: IsoDateString | null;
  completedAt: IsoDateString | null;
  tags: string[];
  fileIds: string[];
  noteIds: string[];
  sortOrder: number;
}

export interface Note extends BaseRecord {
  title: string;
  html: string;
  markdown: string;
  categoryId: string | null;
  projectId: string | null;
  tags: string[];
  favorite: boolean;
}

export interface JournalEntry extends BaseRecord {
  entryDate: string;
  title: string;
  html: string;
  markdown: string;
  tags: string[];
  mood: string | null;
}

export interface Resource extends BaseRecord {
  title: string;
  url: string | null;
  fileId: string | null;
  categoryId: string | null;
  summary: string;
  status: ResourceStatus;
  tags: string[];
  favorite: boolean;
  startedAt: IsoDateString | null;
  completedAt: IsoDateString | null;
}

export interface Snippet extends BaseRecord {
  title: string;
  code: string;
  language: CodeLanguage;
  description: string;
  categoryId: string | null;
  tags: string[];
  favorite: boolean;
}

export interface CalendarEvent extends BaseRecord {
  title: string;
  description: string;
  startAt: IsoDateString;
  endAt: IsoDateString;
  allDay: boolean;
  categoryId: string | null;
  projectId: string | null;
  taskId: string | null;
  location: string;
  reminderMinutes: number | null;
}

export interface Category extends BaseRecord {
  kind: CategoryKind;
  name: string;
  color: string | null;
  sortOrder: number;
}

export interface WorkspaceSettings {
  id: string;
  ownerId: string;
  theme: ThemePreference;
  sidebarCollapsed: boolean;
  storageQuotaBytes: number;
  updatedAt: IsoDateString;
}

export interface ContactMessage {
  id: string;
  ownerId: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: ContactStatus;
  createdAt: IsoDateString;
  updatedAt: IsoDateString;
}

export interface SiteContent {
  id: string;
  ownerId: string;
  headline: string;
  introduction: string;
  biography: string[];
  interests: string[];
  education: Array<{ institution: string; credential: string; period: string; detail: string }>;
  careerGoals: string[];
  achievements: Array<{
    title: string;
    detail: string;
    period: string;
    link: string | null;
  }>;
  skills: Array<{ name: string; group: string; level: number }>;
  socialLinks: Array<{ label: string; url: string }>;
  profileImagePath: string | null;
  updatedAt: IsoDateString;
}

export const COLLECTIONS = {
  profiles: "profiles",
  folders: "folders",
  files: "files",
  projects: "projects",
  tasks: "tasks",
  notes: "notes",
  journal: "journal",
  resources: "resources",
  snippets: "snippets",
  events: "events",
  categories: "categories",
  settings: "settings",
  messages: "messages",
  siteContent: "siteContent",
} as const;

export type CollectionName = (typeof COLLECTIONS)[keyof typeof COLLECTIONS];
