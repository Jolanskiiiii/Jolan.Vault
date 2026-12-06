"use client";

import { useEffect, useState } from "react";
import { ArrowDownToLine, ExternalLink, FileText } from "lucide-react";
import type { VaultFileItem } from "@/lib/data/vault";
import { buttonClasses } from "@/components/ui/button";
import { Badge, ErrorState, Skeleton } from "@/components/ui/status";
import { formatBytes, formatDate, relativeTime } from "@/lib/utils";

/** Anything bigger than this is fetched only as a download, never as preview text. */
const MAX_INLINE_TEXT_BYTES = 2 * 1024 * 1024;
const MAX_PREVIEW_CHARS = 120_000;

const TEXTUAL = /^(text\/|application\/(json|javascript|x-javascript|xml|xhtml|yaml|x-yaml|sql|x-sh|markdown))/i;
const EXTENSION_TEXT = /\.(txt|md|markdown|json|jsonc|csv|tsv|ya?ml|toml|sql|ts|tsx|js|jsx|mjs|cjs|css|scss|html|sh|bash|zsh|py|rb|go|rs|java|kt|php|ini|conf|env|log|gitignore|xml|svg)$/i;

type PreviewKind = "image" | "document" | "text" | "other";

/**
 * `image/svg+xml` is deliberately *not* an inline image: the download route serves
 * it back as plain text so markup cannot execute on this origin, and showing the
 * source is the honest counterpart of that decision.
 */
function previewKind(file: VaultFileItem): PreviewKind {
  const type = file.contentType.toLowerCase();
  if (type.startsWith("image/") && type !== "image/svg+xml") return "image";
  if (type === "application/pdf") return "document";
  if (TEXTUAL.test(type) || EXTENSION_TEXT.test(file.name)) return "text";
  return "other";
}

function MetaList({ file }: { file: VaultFileItem }) {
  const rows: Array<[string, string]> = [
    ["Type", file.contentType || "unknown"],
    ["Size", formatBytes(file.sizeBytes)],
    ["Added", formatDate(file.createdAt, "d MMM yyyy · HH:mm")],
    ["Updated", relativeTime(file.updatedAt)],
    ["Last opened", file.lastAccessedAt ? relativeTime(file.lastAccessedAt) : "not opened yet"],
    ["Location", file.folderName ?? "Vault root"],
  ];

  return (
    <div className="space-y-3">
      <dl className="grid grid-cols-1 gap-x-6 gap-y-1 text-xs sm:grid-cols-2">
        {rows.map(([key, value]) => (
          <div key={key} className="flex items-baseline justify-between gap-3 border-b border-border py-1">
            <dt className="tracking-wide text-foreground-subtle uppercase">{key}</dt>
            <dd className="truncate text-right text-foreground-muted">{value}</dd>
          </div>
        ))}
      </dl>

      {file.description ? (
        <p className="text-sm leading-relaxed text-foreground-muted">{file.description}</p>
      ) : null}

      {file.tags.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5">
          {file.tags.map((tag) => (
            <li key={tag}>
              <Badge>{tag}</Badge>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <a
          href={`/api/vault/${file.id}?inline=1`}
          target="_blank"
          rel="noreferrer"
          className={buttonClasses("secondary", "sm")}
        >
          <ExternalLink className="size-3.5" />
          Open original in a new tab
        </a>
        <a href={`/api/vault/${file.id}`} download={file.name} className={buttonClasses("ghost", "sm")}>
          <ArrowDownToLine className="size-3.5" />
          Download
        </a>
      </div>
    </div>
  );
}

type TextState =
  | { status: "loading" }
  | { status: "ready"; text: string; truncated: boolean }
  | { status: "error"; message: string };

function TextPreview({ file }: { file: VaultFileItem }) {
  const oversized = file.sizeBytes > MAX_INLINE_TEXT_BYTES;
  const [result, setResult] = useState<{ fileId: string; state: TextState } | null>(null);

  useEffect(() => {
    if (oversized) return;

    const controller = new AbortController();
    let cancelled = false;

    fetch(`/api/vault/${file.id}`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`read failed: ${response.status}`);
        return response.text();
      })
      .then((body) => {
        if (cancelled) return;
        setResult({
          fileId: file.id,
          state: {
            status: "ready",
            text: body.slice(0, MAX_PREVIEW_CHARS),
            truncated: body.length > MAX_PREVIEW_CHARS,
          },
        });
      })
      .catch((error: unknown) => {
        if (cancelled || (error as { name?: string }).name === "AbortError") return;
        setResult({
          fileId: file.id,
          state: { status: "error", message: "The text could not be read. Download the file instead." },
        });
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [file.id, oversized]);

  // Derived, so an oversized file never needs a state write to say so.
  const state: TextState = oversized
    ? {
        status: "error",
        message: `${formatBytes(file.sizeBytes)} is too large to show inline. Download it to read the file.`,
      }
    : result?.fileId === file.id
      ? result.state
      : { status: "loading" };

  if (state.status === "loading") {
    return (
      <div className="space-y-2" role="status">
        <span className="sr-only">Loading preview</span>
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-4 w-1/3" />
      </div>
    );
  }

  if (state.status === "error") {
    return <ErrorState title="No inline preview" message={state.message} />;
  }

  return (
    <div className="space-y-2">
      <pre className="max-h-[60vh] overflow-auto rounded-md border border-border bg-surface-elevated p-4 font-mono text-xs leading-relaxed text-foreground">
        {state.text}
      </pre>
      {state.truncated ? (
        <p className="text-xs text-foreground-subtle">
          Showing the first {formatBytes(MAX_PREVIEW_CHARS)} of {formatBytes(file.sizeBytes)}.
        </p>
      ) : null}
    </div>
  );
}

export function FilePreview({ file }: { file: VaultFileItem }) {
  const kind = previewKind(file);

  return (
    <section
      aria-label={`Preview of ${file.name}`}
      className="space-y-4 border-t border-border bg-surface-elevated px-4 py-4"
    >
      {kind === "image" ? (
        <div className="flex justify-center rounded-md border border-border bg-midnight-950/40 p-3">
          <img
            src={`/api/vault/${file.id}?inline=1`}
            alt={`Preview of ${file.name}`}
            loading="lazy"
            className="max-h-[60vh] w-auto max-w-full rounded-sm object-contain"
          />
        </div>
      ) : null}

      {kind === "document" ? (
        <iframe
          src={`/api/vault/${file.id}?inline=1`}
          title={`${file.name} document preview`}
          className="h-[60vh] w-full rounded-md border border-border bg-surface"
        />
      ) : null}

      {kind === "text" ? <TextPreview file={file} /> : null}

      {kind === "other" ? (
        <div className="flex items-start gap-3 rounded-md border border-border bg-surface px-4 py-3">
          <FileText className="mt-0.5 size-4 shrink-0 text-foreground-subtle" />
          <p className="text-sm text-foreground-muted">
            There is no inline preview for {file.contentType || "this file type"}. Download it to open
            the file in a native application.
          </p>
        </div>
      ) : null}

      <MetaList file={file} />
    </section>
  );
}
