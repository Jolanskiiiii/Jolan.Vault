"use client";

import { useId, useState } from "react";
import { Archive, Check, ChevronDown, Mail, Trash2, Undo2 } from "lucide-react";
import { Button, IconButton } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/status";
import { useToast } from "@/components/ui/toast";
import { deleteMessage, setMessageStatus } from "@/components/inbox/actions";
import { formatDateTime, relativeTime } from "@/lib/utils";
import type { ContactMessage } from "@/types/models";

export function MessageRow({ message }: { message: ContactMessage }) {
  const { notify } = useToast();
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  const unread = message.status === "New";
  const subject = message.subject || "(no subject)";

  async function status(status: string, label: string) {
    setPending(status);
    const result = await setMessageStatus(message.id, status);
    setPending(null);
    if (!result.ok) notify("error", `${label} failed`, result.error);
    else notify("success", label);
  }

  async function remove() {
    setPending("delete");
    const result = await deleteMessage(message.id);
    setPending(null);
    setConfirming(false);
    if (!result.ok) notify("error", "Message kept", result.error);
    else notify("success", "Message deleted", `${message.name} — ${subject}`);
  }

  return (
    <li
      className={[
        "border-b border-border last:border-b-0",
        unread ? "bg-accent/6" : "bg-transparent",
      ].join(" ")}
    >
      <div className="flex flex-wrap items-start gap-3 px-4 py-3">
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-controls={panelId}
          className="flex min-w-0 flex-1 items-start gap-3 rounded-sm text-left focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          <span
            aria-hidden
            className={[
              "mt-1.5 size-2 shrink-0 rounded-full",
              unread ? "bg-accent" : "bg-transparent border border-border",
            ].join(" ")}
          />
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-baseline gap-x-2">
              <span
                className={[
                  "truncate text-sm",
                  unread ? "font-medium text-foreground" : "text-foreground",
                ].join(" ")}
              >
                {subject}
              </span>
              <span className="truncate text-xs text-foreground-muted">from {message.name}</span>
            </span>
            {!open ? (
              <span className="mt-0.5 block truncate text-xs text-foreground-subtle">
                {message.message.replace(/\s+/g, " ").trim()}
              </span>
            ) : null}
          </span>
          <ChevronDown
            className={[
              "mt-0.5 size-4 shrink-0 text-foreground-subtle transition-transform duration-150",
              open ? "rotate-180" : "",
            ].join(" ")}
          />
        </button>

        <div className="flex shrink-0 items-center gap-2">
          <Badge tone={unread ? "accent" : message.status === "Read" ? "neutral" : "info"}>
            {message.status}
          </Badge>
          <span className="hidden font-mono text-xs text-foreground-subtle sm:inline" title={formatDateTime(message.createdAt)}>
            {relativeTime(message.createdAt)}
          </span>

          {unread ? (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void status("Read", "Marked read")}
              isPending={pending === "Read"}
            >
              <Check className="size-3.5" />
              Read
            </Button>
          ) : (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => void status("New", "Reopened")}
              isPending={pending === "New"}
            >
              <Undo2 className="size-3.5" />
              Reopen
            </Button>
          )}

          {message.status === "Archived" ? null : (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => void status("Archived", "Archived")}
              isPending={pending === "Archived"}
            >
              <Archive className="size-3.5" />
              Archive
            </Button>
          )}

          <IconButton
            label={`Delete message from ${message.name}`}
            onClick={() => setConfirming(true)}
            className="size-8 hover:text-danger"
          >
            <Trash2 className="size-3.5" />
          </IconButton>
        </div>
      </div>

      {open ? (
        <div id={panelId} className="space-y-4 px-4 pb-4 pl-9">
          <dl className="flex flex-wrap gap-x-8 gap-y-2 text-xs">
            <div>
              <dt className="text-foreground-subtle">Sender email</dt>
              <dd className="mt-0.5">
                <a
                  className="inline-flex items-center gap-1.5 text-accent underline underline-offset-2"
                  href={`mailto:${message.email}`}
                >
                  <Mail className="size-3.5" />
                  {message.email}
                </a>
              </dd>
            </div>
            <div>
              <dt className="text-foreground-subtle">Received</dt>
              <dd className="mt-0.5 font-mono text-foreground-muted">
                {formatDateTime(message.createdAt)}
              </dd>
            </div>
            <div>
              <dt className="text-foreground-subtle">Last touched</dt>
              <dd className="mt-0.5 font-mono text-foreground-muted">
                {formatDateTime(message.updatedAt)}
              </dd>
            </div>
          </dl>

          <p className="whitespace-pre-wrap rounded-sm border border-border bg-surface-elevated px-4 py-3 text-sm leading-relaxed text-foreground">
            {message.message}
          </p>
        </div>
      ) : null}

      <ConfirmDialog
        open={confirming}
        isPending={pending === "delete"}
        title="Delete message"
        confirmLabel="Delete message"
        onCancel={() => setConfirming(false)}
        onConfirm={() => void remove()}
        body={
          <>
            <p>
              “{subject}” from <span className="text-foreground">{message.name}</span> (
              {message.email}) is deleted from the workspace.
            </p>
            <p className="mt-3">
              Nothing else is removed and there is no trash folder — the text is gone for good. The
              sender keeps the address only if you saved it elsewhere.
            </p>
          </>
        }
      />
    </li>
  );
}
