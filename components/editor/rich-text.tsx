"use client";

import { useEffect, useRef } from "react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Link from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import { Markdown } from "tiptap-markdown";
import {
  Bold,
  Code,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  ListOrdered,
  Quote,
  Redo2,
  Strikethrough,
  Undo2,
} from "lucide-react";
import { cn } from "@/lib/utils";

export type RichTextValue = { markdown: string; html: string };

/** tiptap-markdown augments `storage` at runtime but does not declare it. */
function markdownOf(editor: Editor): string {
  const storage = editor.storage as { markdown?: { getMarkdown(): unknown } };
  return String(storage.markdown?.getMarkdown() ?? "");
}

type ToolbarItem = {
  label: string;
  icon: typeof Bold;
  run: (editor: Editor) => void;
  isActive?: (editor: Editor) => boolean;
};

/**
 * `Markdown` serialises to the same subset that `MarkdownBody` renders, so what
 * is authored here is exactly what the published page can safely show.
 */
const TOOLS: ToolbarItem[] = [
  { label: "Bold", icon: Bold, run: (e) => e.chain().focus().toggleBold().run(), isActive: (e) => e.isActive("bold") },
  { label: "Italic", icon: Italic, run: (e) => e.chain().focus().toggleItalic().run(), isActive: (e) => e.isActive("italic") },
  {
    label: "Strikethrough",
    icon: Strikethrough,
    run: (e) => e.chain().focus().toggleStrike().run(),
    isActive: (e) => e.isActive("strike"),
  },
  { label: "Heading", icon: Heading2, run: (e) => e.chain().focus().toggleHeading({ level: 2 }).run(), isActive: (e) => e.isActive("heading", { level: 2 }) },
  { label: "Subheading", icon: Heading3, run: (e) => e.chain().focus().toggleHeading({ level: 3 }).run(), isActive: (e) => e.isActive("heading", { level: 3 }) },
  { label: "Bullet list", icon: List, run: (e) => e.chain().focus().toggleBulletList().run(), isActive: (e) => e.isActive("bulletList") },
  { label: "Numbered list", icon: ListOrdered, run: (e) => e.chain().focus().toggleOrderedList().run(), isActive: (e) => e.isActive("orderedList") },
  { label: "Quote", icon: Quote, run: (e) => e.chain().focus().toggleBlockquote().run(), isActive: (e) => e.isActive("blockquote") },
  {
    label: "Code block",
    icon: Code,
    run: (e) => e.chain().focus().toggleCodeBlock().run(),
    isActive: (e) => e.isActive("codeBlock"),
  },
  {
    label: "Add link",
    icon: Link2,
    run: (e) => {
      const previous = e.getAttributes("link").href as string | undefined;
      const href = window.prompt("Link address", previous ?? "https://");
      if (href === null) return;
      if (!href.trim() || href.trim() === "https://") {
        e.chain().focus().extendMarkRange("link").unsetLink().run();
        return;
      }
      e.chain().focus().extendMarkRange("link").setLink({ href }).run();
    },
    isActive: (e) => e.isActive("link"),
  },
];

export function RichTextEditor({
  initialMarkdown = "",
  ariaLabel,
  placeholder = "Write freely. Markdown, headings, lists, quotes and code are supported.",
  minHeight = 240,
  onChange,
}: {
  initialMarkdown?: string;
  ariaLabel: string;
  placeholder?: string;
  minHeight?: number;
  onChange?: (value: RichTextValue) => void;
}) {
  const latest = useRef<RichTextValue>({ markdown: initialMarkdown, html: "" });

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3, 4] },
        codeBlock: { HTMLAttributes: { class: "jv-code-block" } },
      }),
      Link.configure({
        openOnClick: false,
        autolink: true,
        HTMLAttributes: { rel: "noopener noreferrer nofollow", target: "_blank" },
        // Anything this rejects stays plain text, which is what stops a stored
        // javascript:, data: or tel: URL from reaching a rendered page.
        isAllowedUri: (url: string | undefined) =>
          /^(?:https?:\/\/|mailto:)/i.test((url ?? "").trim()),
      }),
      Placeholder.configure({ placeholder }),
      Markdown.configure({ html: false, breaks: false, transformPastedText: true }),
    ],
    content: "",
    editorProps: { attributes: { class: "tiptap-content", "aria-label": ariaLabel } },
    onCreate: ({ editor: created }) => {
      if (initialMarkdown.trim()) created.commands.setContent(initialMarkdown);
    },
    onUpdate: ({ editor: updated }) => {
      latest.current = {
        markdown: markdownOf(updated),
        html: updated.getHTML(),
      };
      onChange?.(latest.current);
    },
  });

  useEffect(() => {
    if (!editor) return;
    const current = markdownOf(editor);
    if (current !== latest.current.markdown) editor.commands.setContent(initialMarkdown);
    // The document is only re-seeded when the stored value changes underneath an
    // already-mounted editor, so typing must not be interrupted.
  }, [initialMarkdown, editor]);

  if (!editor) {
    return (
      <div
        className="animate-pulse rounded-md border border-border bg-surface-elevated"
        style={{ minHeight }}
        aria-hidden
      />
    );
  }

  return (
    <div className="overflow-hidden rounded-md border border-border bg-surface focus-within:border-border-strong">
      <div
        role="toolbar"
        aria-label={`${ariaLabel} formatting`}
        className="flex flex-wrap items-center gap-0.5 border-b border-border bg-surface-elevated px-2 py-1.5"
      >
        {TOOLS.map((tool) => {
          const Icon = tool.icon;
          const active = tool.isActive?.(editor) ?? false;
          return (
            <button
              key={tool.label}
              type="button"
              title={tool.label}
              aria-label={tool.label}
              aria-pressed={active}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => tool.run(editor)}
              className={cn(
                "rounded-sm p-1.5 transition-colors duration-150",
                active
                  ? "bg-accent text-accent-foreground"
                  : "text-foreground-muted hover:bg-surface-hover hover:text-foreground",
              )}
            >
              <Icon className="size-3.5" />
            </button>
          );
        })}

        <span className="mx-1 h-4 w-px bg-border" aria-hidden />

        <button
          type="button"
          title="Undo"
          aria-label="Undo"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => editor.chain().focus().undo().run()}
          disabled={!editor.can().undo()}
          className="rounded-sm p-1.5 text-foreground-muted hover:bg-surface-hover hover:text-foreground disabled:opacity-35"
        >
          <Undo2 className="size-3.5" />
        </button>
        <button
          type="button"
          title="Redo"
          aria-label="Redo"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => editor.chain().focus().redo().run()}
          disabled={!editor.can().redo()}
          className="rounded-sm p-1.5 text-foreground-muted hover:bg-surface-hover hover:text-foreground disabled:opacity-35"
        >
          <Redo2 className="size-3.5" />
        </button>
      </div>

      <EditorContent editor={editor} />
    </div>
  );
}
