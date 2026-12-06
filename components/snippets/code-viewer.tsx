"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/status";
import { useToast } from "@/components/ui/toast";
import { languageLabel } from "@/components/snippets/language-labels";
import type { CodeLanguage } from "@/types/models";

/**
 * Renders a snippet's code. The `html` prop is the output of Shiki's
 * `codeToHtml`, produced on the server — it is the only HTML this component ever
 * injects. When highlighting is unavailable (unknown grammar, Shiki failure) the
 * caller passes null and the raw text is rendered as a React child, which React
 * escapes. Untrusted text never reaches innerHTML.
 *
 * Copying is deliberately client-side: it touches the clipboard, not the
 * database, so there is no Server Action to abuse.
 */
export function CodeViewer({
  code,
  language,
  html,
  heading = "Code",
}: {
  code: string;
  language: CodeLanguage;
  html: string | null;
  heading?: string;
}) {
  const { notify } = useToast();
  const [copied, setCopied] = useState(false);

  const lines = code.split("\n").length;

  async function copy() {
    try {
      if (!navigator.clipboard?.writeText) throw new Error("clipboard unavailable");
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
      notify("success", "Copied to clipboard", `${lines} line${lines === 1 ? "" : "s"} of ${languageLabel(language)}`);
    } catch {
      notify(
        "error",
        "The browser blocked the copy",
        "Select the code and copy it with Ctrl+C (or use the field in the edit form).",
      );
    }
  }

  return (
    <figure className="m-0 overflow-hidden rounded-md border border-border">
      <figcaption className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface-elevated px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="eyebrow">{heading}</span>
          <Badge tone="neutral">{languageLabel(language)}</Badge>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs tabular-nums text-foreground-subtle">
            {code.length.toLocaleString("en-US")} chars · {lines} lines
          </span>
          <Button variant="secondary" size="sm" onClick={copy} aria-label={`Copy the ${languageLabel(language)} code`}>
            {copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
            {copied ? "Copied" : "Copy"}
          </Button>
        </div>
      </figcaption>

      {html ? (
        <div
          // Shiki's own output only — never stored text. See lib/data/snippets.ts.
          dangerouslySetInnerHTML={{ __html: html }}
          className="bg-midnight-800 [&_pre]:m-0 [&_pre]:overflow-x-auto [&_pre]:p-4 [&_pre]:font-mono [&_pre]:text-[13px] [&_pre]:leading-relaxed [&_code]:font-mono"
        />
      ) : (
        <pre
          tabIndex={0}
          className="m-0 overflow-x-auto bg-midnight-800 p-4 font-mono text-[13px] leading-relaxed text-ice-100"
        >
          <code>{code}</code>
        </pre>
      )}
    </figure>
  );
}
