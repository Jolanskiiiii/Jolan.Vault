import Link from "next/link";
import type { Route } from "next";
import { ArrowLeft } from "lucide-react";
import { redirect } from "next/navigation";
import { requireOwner } from "@/lib/auth/dal";
import { isDayKey, journalDocId, resolveEntryForDate, todayKey } from "@/lib/data/journal";
import { EntryForm } from "@/components/journal/entry-form";
import { buttonClasses } from "@/components/ui/button";
import { Card, CardBody, PageHeader } from "@/components/ui/surface";
import { ErrorState } from "@/components/ui/status";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "New journal entry" };

/**
 * Defaults to today in Asia/Manila. A `?date=` from the calendar strip opens a
 * specific day. An unwritten day is built in memory only — no document is created
 * during a render, and nothing lands in Firestore until the entry is saved.
 */
export default async function NewJournalEntryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const owner = await requireOwner();
  const params = await searchParams;
  const requested = Array.isArray(params.date) ? (params.date[0] ?? "") : (params.date ?? "");
  const day = isDayKey(requested) ? requested : todayKey();

  // Rendered outside the try/catch: JSX built inside a catch block would be
  // attributed to the failed read rather than to the tree it belongs to.
  const ready = await prepareEntry(owner.uid, day);

  if (!ready) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 lg:px-8">
        <ErrorState
          title="This day could not be opened"
          message="The workspace could not be read, so no entry was started. Nothing was written."
        />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title={formatDate(`${day}T00:00:00`, "EEEE, d MMMM yyyy")}
        description="Manila time. This day has no entry yet, so saving creates the only document for it."
        actions={
          <Link href={"/dashboard/journal" as Route} className={buttonClasses("ghost", "sm")}>
            <ArrowLeft className="size-3.5" aria-hidden />
            Journal
          </Link>
        }
      />

      <Card className="mt-6">
        <CardBody>
          <EntryForm entry={ready.entry} />
        </CardBody>
      </Card>
    </div>
  );
}

/** Resolves the day, or `null` when the workspace could not be read. */
async function prepareEntry(uid: string, day: string) {
  try {
    const { entry, exists } = await resolveEntryForDate(uid, day);
    if (exists) redirect(`/dashboard/journal/${journalDocId(uid, day)}` as Route);
    return { entry };
  } catch (error) {
    if (isRedirect(error)) throw error;
    console.error("[journal] new entry read failed", error);
    return null;
  }
}

/** `redirect` throws; that control-flow error must reach the framework intact. */
function isRedirect(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    String((error as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")
  );
}
