import { describe, expect, it } from "vitest";
import {
  categoryInputSchema,
  contactInputSchema,
  eventInputSchema,
  fileInputSchema,
  folderInputSchema,
  journalInputSchema,
  noteInputSchema,
  projectInputSchema,
  settingsInputSchema,
  snippetInputSchema,
  taskInputSchema,
} from "@/lib/validation/entities";

/**
 * These schemas are the last line of defence: a form can be edited around them,
 * so each case here pins the rule that keeps junk out of the owner's data.
 */

describe("contact form", () => {
  const base = {
    name: "Ada",
    email: "ada@example.com",
    subject: "",
    message: "I liked the dashboard project and would like to talk about it.",
  };

  it("accepts a real message", () => {
    expect(contactInputSchema.safeParse(base).success).toBe(true);
  });

  it("rejects a malformed email, an empty name and a one-word message", () => {
    expect(contactInputSchema.safeParse({ ...base, email: "not-an-email" }).success).toBe(false);
    expect(contactInputSchema.safeParse({ ...base, name: "   " }).success).toBe(false);
    expect(contactInputSchema.safeParse({ ...base, message: "hi" }).success).toBe(false);
  });

  it("does not let a visitor smuggle a longer message than the column", () => {
    expect(contactInputSchema.safeParse({ ...base, message: "x".repeat(4001) }).success).toBe(false);
  });
});

describe("projects", () => {
  const base = {
    title: "JOLAN.VAULT",
    slug: "jolan-vault",
    summary: "",
    body: "",
    status: "Active",
    technologies: "",
    featured: "false",
    publishedToPortfolio: "false",
    sortOrder: "0",
  };

  it.each(["Jolan Vault", "jolan--vault", "-jolan", "jolan vault", "../etc", "x".repeat(81)])(
    "rejects the slug %s",
    (slug) => {
      expect(projectInputSchema.safeParse({ ...base, slug }).success).toBe(false);
    },
  );

  it("accepts a lowercase hyphenated slug and coerces the form strings", () => {
    const parsed = projectInputSchema.safeParse({
      ...base,
      slug: "phase-2-migration",
      sortOrder: "3",
      featured: "true",
    });
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.sortOrder).toBe(3);
    expect(parsed.data.featured).toBe(true);
    expect(parsed.data.publishedToPortfolio).toBe(false);
  });

  it("reads an unchecked switch as false rather than the truthy string", () => {
    for (const value of ["false", "0", "", undefined]) {
      const parsed = projectInputSchema.safeParse({ ...base, publishedToPortfolio: value });
      expect(parsed.success ? parsed.data.publishedToPortfolio : "failed").toBe(false);
    }
    const on = projectInputSchema.safeParse({ ...base, publishedToPortfolio: "on" });
    expect(on.success ? on.data.publishedToPortfolio : "failed").toBe(true);
  });

  it("refuses an unpublished status it does not know", () => {
    expect(projectInputSchema.safeParse({ ...base, status: "Shippped" }).success).toBe(false);
  });

  it("rejects a repository link that is not a URL", () => {
    expect(
      projectInputSchema.safeParse({ ...base, repositoryUrl: "github.com/foo/bar" }).success,
    ).toBe(false);
    expect(
      projectInputSchema.safeParse({ ...base, repositoryUrl: "https://github.com/foo/bar" })
        .success,
    ).toBe(true);
    expect(projectInputSchema.safeParse({ ...base, repositoryUrl: "" }).success).toBe(true);
  });
});

describe("vault files and folders", () => {
  const file = {
    name: "contract.pdf",
    storagePath: "owners/uid-1/contract.pdf",
    contentType: "application/pdf",
    sizeBytes: "1024",
    folderId: "",
    tags: "work, signed",
    description: "",
    favorite: "on",
    archived: "",
  };

  it("normalises a comma tag list into lowercase entries", () => {
    const parsed = fileInputSchema.parse(file);
    expect(parsed.tags).toEqual(["work", "signed"]);
    expect(parsed.favorite).toBe(true);
    expect(parsed.archived).toBe(false);
    expect(parsed.folderId).toBeNull();
  });

  it("accepts an empty tag field instead of failing on a blank entry", () => {
    for (const tags of ["", "   ", ",,", []]) {
      const parsed = fileInputSchema.safeParse({ ...file, tags });
      expect(parsed.success ? parsed.data.tags : "failed").toEqual([]);
    }
  });

  it("caps a single upload at the storage limit", () => {
    expect(fileInputSchema.safeParse({ ...file, sizeBytes: String(250 * 1024 * 1024) }).success).toBe(
      true,
    );
    expect(
      fileInputSchema.safeParse({ ...file, sizeBytes: String(250 * 1024 * 1024 + 1) }).success,
    ).toBe(false);
    expect(fileInputSchema.safeParse({ ...file, sizeBytes: "-1" }).success).toBe(false);
  });

  it("requires a name and a hex accent colour", () => {
    expect(folderInputSchema.safeParse({ name: "", parentId: null, description: "" }).success).toBe(
      false,
    );
    const accents = folderInputSchema.safeParse({
      name: "Contracts",
      parentId: null,
      description: "",
      accent: "#8B7CC9",
    });
    expect(accents.success).toBe(true);
    expect(
      folderInputSchema.safeParse({
        name: "Contracts",
        parentId: null,
        description: "",
        accent: "rebeccapurple",
      }).success,
    ).toBe(false);
  });
});

describe("tasks, notes and journal", () => {
  const task = {
    projectId: "",
    parentTaskId: "",
    title: "Draft the proposal",
    description: "",
    status: "InProgress",
    priority: "High",
    tags: "",
    fileIds: [],
    noteIds: [],
    sortOrder: "0",
  };

  it("accepts a task with no due date and rejects an unknown status", () => {
    expect(taskInputSchema.safeParse(task).success).toBe(true);
    expect(taskInputSchema.safeParse({ ...task, status: "Done" }).success).toBe(false);
    expect(taskInputSchema.safeParse({ ...task, dueAt: "2026-13-45T99:99" }).success).toBe(false);
  });

  it("needs a note title but tolerates an empty body", () => {
    expect(noteInputSchema.safeParse({ title: "", html: "", markdown: "" }).success).toBe(false);
    expect(
      noteInputSchema.safeParse({
        title: "Standup",
        html: "",
        markdown: "",
        categoryId: "",
        projectId: "",
        tags: "Team",
        favorite: "true",
      }).success,
    ).toBe(true);
  });

  it("keeps journal entries on a calendar date, not a timestamp", () => {
    const body = { title: "", html: "", markdown: "", tags: "", mood: null };
    expect(journalInputSchema.safeParse({ ...body, entryDate: "2026-01-31" }).success).toBe(true);
    expect(journalInputSchema.safeParse({ ...body, entryDate: "2026-1-31" }).success).toBe(false);
    expect(journalInputSchema.safeParse({ ...body, entryDate: "31/01/2026" }).success).toBe(false);
    expect(journalInputSchema.safeParse({ ...body, entryDate: "" }).success).toBe(false);
  });
});

describe("snippets, events, categories and settings", () => {
  const snippet = {
    title: "Debounce",
    code: "function debounce() {}",
    language: "typescript",
    description: "",
    categoryId: "",
    tags: "",
    favorite: "",
  };

  it("rejects an empty snippet and a language outside the highlighter set", () => {
    expect(snippetInputSchema.safeParse({ ...snippet, code: "" }).success).toBe(false);
    expect(snippetInputSchema.safeParse({ ...snippet, code: "x".repeat(40_001) }).success).toBe(
      false,
    );
    expect(snippetInputSchema.safeParse({ ...snippet, language: "brainfuck" }).success).toBe(false);
    expect(snippetInputSchema.safeParse(snippet).success).toBe(true);
  });

  const event = {
    title: "Review",
    description: "",
    startAt: "2026-02-01T09:00:00",
    endAt: "2026-02-01T10:00:00",
    allDay: "",
    categoryId: "",
    projectId: "",
    taskId: "",
    location: "",
  };

  it("needs a date and time, not just a date", () => {
    expect(eventInputSchema.safeParse(event).success).toBe(true);
    expect(eventInputSchema.safeParse({ ...event, startAt: "2026-02-01" }).success).toBe(false);
    expect(eventInputSchema.safeParse({ ...event, title: "" }).success).toBe(false);
  });

  it("sorts categories by a bounded order value", () => {
    const category = { kind: "note", name: "Work", color: null, sortOrder: "4" };
    const parsed = categoryInputSchema.safeParse(category);
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.sortOrder).toBe(4);
    expect(categoryInputSchema.safeParse({ ...category, sortOrder: "9000" }).success).toBe(true);
    expect(categoryInputSchema.safeParse({ ...category, sortOrder: "99990" }).success).toBe(false);
    expect(categoryInputSchema.safeParse({ ...category, kind: "whatever" }).success).toBe(false);
  });

  it("keeps the storage quota inside a sane range", () => {
    const settings = { theme: "dark", sidebarCollapsed: "", storageQuotaBytes: String(1024 ** 3) };
    expect(settingsInputSchema.safeParse(settings).success).toBe(true);
    expect(
      settingsInputSchema.safeParse({ ...settings, storageQuotaBytes: "1024" }).success,
    ).toBe(false);
    expect(settingsInputSchema.safeParse({ ...settings, theme: "neon" }).success).toBe(false);
  });
});
