import Link from "next/link";
import type { Route } from "next";
import type { ReactNode } from "react";

/**
 * Markdown is the stored form of every rich text body, and some of those bodies
 * are published. Rendering it by handing stored HTML to the browser would make a
 * typo in the editor a cross-site-scripting bug, so this component parses a
 * deliberate subset of Markdown into React elements instead. Everything that is
 * not recognised becomes escaped text, which is the safe default by construction.
 *
 * Supported: #/##/### headings, - and 1. lists, > quotes, ``` fences, --- rules,
 * paragraphs, **bold**, *italic*, `inline code`, [links](https://…) and images.
 */

const SAFE_HREF = /^(https?:\/\/|mailto:|\/)/i;
const LIST_BULLET = /^\s*[-*]\s+(.*)$/;
const LIST_ORDERED = /^\s*\d+[.)]\s+(.*)$/;
const HEADING = /^(#{1,3})\s+(.*)$/;
const FENCE = /^\s*```(?:([\w+-]+))?\s*$/;
const RULE = /^\s*(?:---+|\*\*\*+)\s*$/;
const QUOTE = /^\s*>\s?(.*)$/;
const IMAGE = /^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)$/;

type Block =
  | { kind: "heading"; level: number; text: string }
  | { kind: "paragraph"; text: string }
  | { kind: "quote"; lines: string[] }
  | { kind: "code"; language: string; lines: string[] }
  | { kind: "list"; ordered: boolean; items: string[] }
  | { kind: "rule" };

export function parseMarkdown(source: string): Block[] {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  let quote: string[] | null = null;
  let code: Extract<Block, { kind: "code" }> | null = null;

  const flushParagraph = () => {
    if (paragraph.length) blocks.push({ kind: "paragraph", text: paragraph.join(" ") });
    paragraph = [];
  };
  const flushList = () => {
    if (list) blocks.push({ kind: "list", ordered: list.ordered, items: list.items });
    list = null;
  };
  const flushQuote = () => {
    if (quote?.length) blocks.push({ kind: "quote", lines: quote });
    quote = null;
  };
  const flushAll = () => {
    flushParagraph();
    flushList();
    flushQuote();
  };

  for (const line of lines) {
    if (code) {
      const closing = FENCE.exec(line);
      if (closing) {
        blocks.push(code);
        code = null;
      } else {
        code.lines.push(line);
      }
      continue;
    }

    const fence = FENCE.exec(line);
    if (fence) {
      flushAll();
      code = { kind: "code", language: fence[1] ?? "", lines: [] };
      continue;
    }

    if (!line.trim()) {
      flushAll();
      continue;
    }

    if (RULE.test(line)) {
      flushAll();
      blocks.push({ kind: "rule" });
      continue;
    }

    const heading = HEADING.exec(line);
    if (heading) {
      flushAll();
      blocks.push({ kind: "heading", level: heading[1].length, text: heading[2] });
      continue;
    }

    const quoted = QUOTE.exec(line);
    if (quoted) {
      flushParagraph();
      flushList();
      quote = quote ?? [];
      quote.push(quoted[1]);
      continue;
    }
    flushQuote();

    const bullet = LIST_BULLET.exec(line);
    const ordered = LIST_ORDERED.exec(line);
    if (bullet || ordered) {
      flushParagraph();
      const isOrdered = Boolean(ordered);
      const text = (bullet?.[1] ?? ordered?.[1] ?? "").trim();
      if (!list || list.ordered !== isOrdered) {
        flushList();
        list = { ordered: isOrdered, items: [] };
      }
      list.items.push(text);
      continue;
    }
    flushList();

    paragraph.push(line.trim());
  }

  if (code) blocks.push(code);
  flushAll();
  return blocks;
}

const INLINE = /(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`|\[[^\]]+\]\((?:https?:\/\/|mailto:|\/)[^)\s]+\))/g;

export function renderInline(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let cursor = 0;
  let key = 0;

  for (const match of text.matchAll(INLINE)) {
    const index = match.index ?? 0;
    if (index > cursor) nodes.push(text.slice(cursor, index));
    const token = match[0];

    if (token.startsWith("**")) {
      nodes.push(<strong key={key++}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith("`")) {
      nodes.push(
        <code
          key={key++}
          className="rounded-sm bg-surface-elevated px-1 py-0.5 font-mono text-[0.9em]"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith("[")) {
      const split = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(token);
      const label = split?.[1] ?? token;
      const href = split?.[2] ?? "";
      nodes.push(
        SAFE_HREF.test(href) ? (
          <Link key={key++} href={href as Route} className="text-accent underline underline-offset-2">
            {label}
          </Link>
        ) : (
          label
        ),
      );
    } else {
      nodes.push(<em key={key++}>{token.slice(1, -1)}</em>);
    }

    cursor = index + token.length;
  }

  if (cursor < text.length) nodes.push(text.slice(cursor));
  return nodes;
}

export function MarkdownBody({
  source,
  className,
}: {
  source: string;
  className?: string;
}) {
  const blocks = parseMarkdown(source ?? "");
  let key = 0;

  return (
    <div className={["max-w-none space-y-4 text-[15px] leading-relaxed", className]
      .filter(Boolean)
      .join(" ")}
    >
      {blocks.map((block) => {
        const nodeKey = key++;
        switch (block.kind) {
          case "heading": {
            const size = ["text-xl", "text-lg", "text-base"][block.level - 1] ?? "text-base";
            const Tag = block.level === 1 ? "h2" : block.level === 2 ? "h3" : "h4";
            return (
              <Tag key={nodeKey} className={`${size} font-medium text-foreground`}>
                {renderInline(block.text)}
              </Tag>
            );
          }
          case "list":
            return block.ordered ? (
              <ol key={nodeKey} className="list-decimal space-y-1 pl-6 text-foreground-muted">
                {block.items.map((item, index) => (
                  <li key={index}>{renderInline(item)}</li>
                ))}
              </ol>
            ) : (
              <ul key={nodeKey} className="list-disc space-y-1 pl-6 text-foreground-muted">
                {block.items.map((item, index) => (
                  <li key={index}>{renderInline(item)}</li>
                ))}
              </ul>
            );
          case "quote":
            return (
              <blockquote
                key={nodeKey}
                className="border-l-2 border-accent/60 pl-4 italic text-foreground-muted"
              >
                {block.lines.map((line, index) => (
                  <p key={index}>{renderInline(line)}</p>
                ))}
              </blockquote>
            );
          case "code":
            return (
              <pre
                key={nodeKey}
                tabIndex={0}
                className="overflow-x-auto rounded-md border border-border bg-surface p-4 font-mono text-[13px] leading-relaxed text-foreground"
              >
                <code data-language={block.language || undefined}>
                  {block.lines.join("\n")}
                </code>
              </pre>
            );
          case "rule":
            return <hr key={nodeKey} className="border-border" />;
          default: {
            const image = IMAGE.exec(block.text.trim());
            if (image && SAFE_HREF.test(image[2])) {
              return (
                // Owner-authored remote imagery, so plain <img> keeps the aspect
                // free of next/image host allowlisting on this surface.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={nodeKey}
                  src={image[2]}
                  alt={image[1]}
                  className="max-h-[420px] w-auto rounded-md border border-border"
                  loading="lazy"
                />
              );
            }
            return (
              <p key={nodeKey} className="text-foreground-muted">
                {renderInline(block.text)}
              </p>
            );
          }
        }
      })}
    </div>
  );
}
