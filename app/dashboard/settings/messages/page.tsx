import Link from "next/link";
import type { ReactNode } from "react";
import type { Route } from "next";
import { Archive, Check, Inbox, MailWarning } from "lucide-react";
import { requireOwner } from "@/lib/auth/dal";
import { Badge, EmptyState, ErrorState } from "@/components/ui/status";
import { PageHeader } from "@/components/ui/surface";
import { buttonClasses } from "@/components/ui/button";
import { MessageRow } from "@/components/inbox/message-row";
import { MarkAllRead } from "@/components/inbox/mark-all-read";
import { listMessages, messageStatusCounts } from "@/components/inbox/queries";
import {
  MESSAGE_STATUSES,
  inboxHref,
  settingsTabHref,
  type InboxStatus,
} from "@/components/settings/tabs";
import { messageStatusSchema } from "@/lib/validation/entities";
import { cn, truncate } from "@/lib/utils";
import type { ContactStatus } from "@/types/models";

export const metadata = { title: "Messages" };

const STATUS_ICON: Record<ContactStatus, typeof Inbox> = {
  New: MailWarning,
  Read: Check,
  Archived: Archive,
};

const EMPTY_COPY: Record<ContactStatus | "All", { title: string; description: string }> = {
  All: {
    title: "The inbox is empty",
    description:
      "Anything sent through the public contact form lands here, newest first. Nothing has arrived yet.",
  },
  New: {
    title: "Nothing unread",
    description: "Every message that came in has been opened or archived.",
  },
  Read: {
    title: "No read messages",
    description: "Messages you mark as read collect here, still searchable by sender.",
  },
  Archived: {
    title: "The archive is empty",
    description: "Archived messages drop out of the default view but are kept until you purge them.",
  },
};

export default async function MessagesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const owner = await requireOwner();
  const params = await searchParams;

  const rawStatus = Array.isArray(params.status) ? params.status[0] : params.status;
  const parsedStatus = messageStatusSchema.safeParse(rawStatus);
  const status: InboxStatus = parsedStatus.success ? parsedStatus.data : null;
  const rawBefore = Array.isArray(params.before) ? params.before[0] : params.before;
  const before = rawBefore && rawBefore.trim() ? rawBefore.trim() : null;

  let view: Awaited<ReturnType<typeof readInbox>> | null = null;
  try {
    view = await readInbox(owner.uid, status, before);
  } catch (error) {
    console.error("[settings] inbox read failed", error);
  }

  if (!view) {
    return (
      <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6 lg:px-8">
        <PageHeader title="Messages" description="Contact form submissions from the public site." />
        <div className="mt-6 flex flex-wrap gap-2">
          <Link href={inboxHref(status)} className={buttonClasses("secondary", "sm")}>
            Try again
          </Link>
          <Link href={"/dashboard/settings" as Route} className={buttonClasses("ghost", "sm")}>
            Settings
          </Link>
          <Link href={"/dashboard" as Route} className={buttonClasses("ghost", "sm")}>
            Overview
          </Link>
        </div>
        <ErrorState
          className="mt-6"
          title="The inbox could not be read"
          message="Firestore is unreachable or the backend credentials are missing. No message was marked, archived or deleted."
        />
      </div>
    );
  }

  const { counts, rows, nextCursor } = view;
  const heading =
    counts.New > 0
      ? `${counts.New} unread of ${counts.total} total`
      : `${counts.total} ${counts.total === 1 ? "message" : "messages"}, nothing unread`;

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title="Messages"
        description={`Contact form submissions, newest first. ${heading}.`}
        actions={
          <>
            <MarkAllRead newCount={counts.New} />
            <Link href={settingsTabHref("danger")} className={buttonClasses("ghost", "sm")}>
              Danger zone
            </Link>
            <Link href={"/dashboard" as Route} className={buttonClasses("ghost", "sm")}>
              Overview
            </Link>
          </>
        }
      />

      <nav aria-label="Filter messages by status" className="mt-6 flex flex-wrap items-center gap-2">
        <ul className="flex flex-wrap items-center gap-2">
          <li>
            <FilterChip
              label="All"
              count={counts.total}
              href={inboxHref()}
              active={status === null}
            />
          </li>
          {MESSAGE_STATUSES.map((entry) => {
            const Icon = STATUS_ICON[entry];
            return (
              <li key={entry}>
                <FilterChip
                  label={entry}
                  icon={<Icon className="size-3.5" />}
                  count={counts[entry]}
                  href={inboxHref(entry)}
                  active={status === entry}
                />
              </li>
            );
          })}
        </ul>
      </nav>

      {before ? (
        <p className="mt-4 text-xs text-foreground-muted">
          Showing messages older than {truncate(before, 32)}.{" "}
          <Link href={inboxHref(status)} className="text-accent underline">
            Back to newest
          </Link>
        </p>
      ) : null}

      {rows.length === 0 ? (
        <EmptyState
          className="mt-6"
          icon={Inbox}
          title={EMPTY_COPY[status ?? "All"].title}
          description={EMPTY_COPY[status ?? "All"].description}
          action={
            status ? (
              <Link href={inboxHref()} className={buttonClasses("secondary", "sm")}>
                Show all messages
              </Link>
            ) : null
          }
        />
      ) : (
        <ul className="mt-6 divide-y divide-border overflow-hidden rounded-md border border-border bg-surface">
          {rows.map((message) => (
            <MessageRow key={message.id} message={message} />
          ))}
        </ul>
      )}

      {nextCursor ? (
        <div className="mt-4 flex justify-center">
          <Link href={inboxHref(status, nextCursor)} className={buttonClasses("secondary", "md")}>
            Load older
          </Link>
        </div>
      ) : rows.length > 0 ? (
        <p className="mt-4 text-center text-xs text-foreground-subtle">
          End of the list — {rows.length} {rows.length === 1 ? "message" : "messages"} on this page.
        </p>
      ) : null}
    </div>
  );
}

async function readInbox(ownerId: string, status: InboxStatus, before: string | null) {
  const [counts, page] = await Promise.all([
    messageStatusCounts(ownerId),
    listMessages(ownerId, { status, cursor: before }),
  ]);
  return { counts, rows: page.rows, nextCursor: page.nextCursor };
}

function FilterChip({
  label,
  count,
  href,
  active,
  icon,
}: {
  label: string;
  count: number;
  href: Route;
  active: boolean;
  icon?: ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "true" : undefined}
      className={cn(
        "inline-flex items-center gap-2 rounded-sm border px-3 py-1.5 text-xs transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2",
        active
          ? "border-accent/50 bg-accent/12 text-foreground"
          : "border-border bg-surface text-foreground-muted hover:bg-surface-hover hover:text-foreground",
      )}
    >
      {icon}
      {label}
      <Badge tone={active ? "accent" : "neutral"} className="font-mono tabular-nums">
        {count}
      </Badge>
    </Link>
  );
}
