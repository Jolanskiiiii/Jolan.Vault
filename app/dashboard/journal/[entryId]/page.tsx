import Link from "next/link";
import type { Route } from "next";
import { ArrowLeft, BookOpen } from "lucide-react";
import { requireOwner } from "@/lib/auth/dal";
import { getEntry } from "@/lib/data/journal";
import { EntryForm } from "@/components/journal/entry-form";
import { EntryTags } from "@/components/journal/entry-tags";
import { MarkdownBody } from "@/components/editor/markdown-body";
import { buttonClasses } from "@/components/ui/button";
import { Card, CardBody, CardHeader, Divider, PageHeader } from "@/components/ui/surface";
import { EmptyState, ErrorState } from "@/components/ui/status";
import { formatDateTime, formatDate } from "@/lib/utils";

export const metadata = { title: "Journal entry" };

/**
 * Private surface, owner-scoped read. An id that is not this workspace's document
 * returns null from `getEntry`, so a guessed address reveals nothing about
 * whether the entry exists for someone else.
 */
export default async function JournalEntryPage({
  params,
}: {
  params: Promise<{ entryId: string }>;
}) {
  const owner = await requireOwner();
  const { entryId } = await params;

  let entry: Awaited<ReturnType<typeof getEntry>> = null;
  let readError: string | null = null;

  try {
    entry = await getEntry(owner.uid, entryId);
  } catch (error) {
    console.error("[journal] entry read failed", error);
    readError = "This entry could not be read. The backend may be unreachable.";
  }

  if (readError) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 lg:px-8">
        <ErrorState title="Entry unavailable" message={readError} />
      </div>
    );
  }

  if (!entry) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 lg:px-8">
        <EmptyState
          icon={BookOpen}
          title="No entry with that address"
          description="Either it was deleted, or the day was never saved. Days only exist after their first save, so an unwritten day is not a missing record."
          action={
            <Link href={"/dashboard/journal" as Route} className={buttonClasses("secondary", "sm")}>
              <ArrowLeft className="size-3.5" aria-hidden />
              Back to the journal
            </Link>
          }
        />
      </div>
    );
  }

  const dayLabel = formatDate(`${entry.entryDate}T00:00:00`, "EEEE, d MMMM yyyy");

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 lg:px-8">
      <Link
        href={"/dashboard/journal" as Route}
        className="inline-flex items-center gap-1.5 text-xs text-foreground-muted hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" aria-hidden />
        Journal
      </Link>

      <PageHeader
        className="mt-4"
        title={entry.title || dayLabel}
        description={
          entry.title
            ? `${dayLabel} · stored ${formatDateTime(entry.createdAt)}`
            : `Stored ${formatDateTime(entry.createdAt)}`
        }
      />

      {entry.markdown.trim() ? (
        <Card className="mt-6">
          <CardHeader title="As it reads today" description="Rendered from the stored markdown." />
          <CardBody>
            <MarkdownBody source={entry.markdown} />
          </CardBody>
        </Card>
      ) : (
        <p className="mt-6 rounded-md border border-dashed border-border px-4 py-8 text-center text-sm text-foreground-muted">
          This day was opened but nothing was written yet.
        </p>
      )}

      <Card className="mt-6">
        <CardHeader
          title="Edit"
          description="Saving writes the single document for this date. Nothing is saved while you type."
        />
        <CardBody>
          <EntryForm entry={entry} />

          <Divider className="my-6" />

          <EntryTags entryId={entry.id} tags={entry.tags ?? []} />
        </CardBody>
      </Card>
    </div>
  );
}
