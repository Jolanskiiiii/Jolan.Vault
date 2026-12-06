import Link from "next/link";
import type { Route } from "next";
import { ArrowLeft } from "lucide-react";
import { requireOwner } from "@/lib/auth/dal";
import { listCategories } from "@/lib/data/categories";
import { listProjectOptions } from "@/lib/data/notes";
import { NoteForm } from "@/components/notes/note-form";
import { buttonClasses } from "@/components/ui/button";
import { Card, CardBody, PageHeader } from "@/components/ui/surface";
import { ErrorState } from "@/components/ui/status";

export const metadata = { title: "New note" };

export default async function NewNotePage() {
  const owner = await requireOwner();

  let categories: Awaited<ReturnType<typeof listCategories>> = [];
  let projects: Awaited<ReturnType<typeof listProjectOptions>> = [];
  let loadError: string | null = null;

  try {
    [categories, projects] = await Promise.all([
      listCategories(owner.uid, "note"),
      listProjectOptions(owner.uid),
    ]);
  } catch (error) {
    console.error("[notes] new form read failed", error);
    loadError = "The workspace could not be read, so categories and projects are unavailable.";
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title="New note"
        description="Nothing is written until you press Create note."
        actions={
          <Link href={"/dashboard/notes" as Route} className={buttonClasses("ghost", "sm")}>
            <ArrowLeft className="size-3.5" aria-hidden />
            All notes
          </Link>
        }
      />

      {loadError ? <ErrorState className="mt-6" message={loadError} /> : null}

      <Card className="mt-6">
        <CardBody>
          <NoteForm ownerId={owner.uid} categories={categories} projects={projects} />
        </CardBody>
      </Card>
    </div>
  );
}
