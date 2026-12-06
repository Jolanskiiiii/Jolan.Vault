import Link from "next/link";
import type { Route } from "next";
import { ArrowLeft, NotebookText } from "lucide-react";
import { requireOwner } from "@/lib/auth/dal";
import { listCategories } from "@/lib/data/categories";
import { getNote, getNoteLinks, listProjectOptions } from "@/lib/data/notes";
import { NoteDetail } from "@/components/notes/note-detail";
import { buttonClasses } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/surface";
import { EmptyState, ErrorState } from "@/components/ui/status";

export const metadata = { title: "Note" };

export default async function NotePage({
  params,
}: {
  params: Promise<{ noteId: string }>;
}) {
  const owner = await requireOwner();
  const { noteId } = await params;

  let note: Awaited<ReturnType<typeof getNote>> = null;
  let readError: string | null = null;

  try {
    note = await getNote(owner.uid, noteId);
  } catch (error) {
    console.error("[notes] read failed", error);
    readError = "This note could not be read. The backend may be unreachable.";
  }

  if (readError) {
    return (
      <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
        <ErrorState title="Note unavailable" message={readError} />
      </div>
    );
  }

  if (!note) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 lg:px-8">
        <EmptyState
          icon={NotebookText}
          title="That note is no longer here"
          description="It was deleted, or the address does not belong to a note in this workspace. Nothing was hidden from you — the document simply does not exist."
          action={
            <Link href={"/dashboard/notes" as Route} className={buttonClasses("secondary", "sm")}>
              <ArrowLeft className="size-3.5" aria-hidden />
              Back to notes
            </Link>
          }
        />
      </div>
    );
  }

  let categories: Awaited<ReturnType<typeof listCategories>> = [];
  let projects: Awaited<ReturnType<typeof listProjectOptions>> = [];
  let links: Awaited<ReturnType<typeof getNoteLinks>> = { project: null, tasks: [], files: [] };
  let sideError: string | null = null;

  try {
    [categories, projects, links] = await Promise.all([
      listCategories(owner.uid, "note"),
      listProjectOptions(owner.uid),
      getNoteLinks(owner.uid, note),
    ]);
  } catch (error) {
    console.error("[notes] linked records read failed", error);
    sideError = "The note loaded, but its category, project and linked records could not be read.";
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
      <Link
        href={"/dashboard/notes" as Route}
        className="inline-flex items-center gap-1.5 text-xs text-foreground-muted hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" aria-hidden />
        All notes
      </Link>

      {sideError ? <ErrorState className="mt-4" message={sideError} /> : null}

      <div className="mt-6">
        <NoteDetail
          ownerId={owner.uid}
          note={note}
          categories={categories}
          projects={projects}
          links={links}
        />
      </div>

      <Card className="mt-10">
        <CardBody className="text-xs leading-relaxed text-foreground-subtle">
          Journal entries and notes stay inside the dashboard. Nothing published to the portfolio
          reads from this route.
        </CardBody>
      </Card>
    </div>
  );
}
