import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireOwner } from "@/lib/auth/dal";
import { listCategories } from "@/lib/data/categories";
import { Card, CardBody, PageHeader } from "@/components/ui/surface";
import { ErrorState } from "@/components/ui/status";
import { SnippetForm } from "@/components/snippets/snippet-form";
import { COLLECTIONS } from "@/types/models";

export const metadata = { title: "New snippet" };

export default async function NewSnippetPage() {
  const owner = await requireOwner();

  let categories: Awaited<ReturnType<typeof listCategories>> | null = null;
  try {
    categories = await listCategories(owner.uid, "snippet");
  } catch (error) {
    console.error(`[snippets] ${COLLECTIONS.snippets} new-page read failed`, error);
  }

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title="New snippet"
        description="Paste code you want to keep. It is stored as text — the library highlights it, never runs it."
      />
      <Link
        href="/dashboard/snippets"
        className="mt-4 inline-flex items-center gap-1.5 text-sm text-foreground-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        <ArrowLeft className="size-4" aria-hidden /> Back to the library
      </Link>

      {!categories ? (
        <ErrorState
          className="mt-6"
          title="The form could not be prepared"
          message="Categories could not be loaded, so the form has nothing to offer yet. Nothing was changed."
        />
      ) : (
        <Card className="mt-6">
          <CardBody>
            <SnippetForm
              ownerId={owner.uid}
              categories={categories}
              submitLabel="Save snippet"
            />
          </CardBody>
        </Card>
      )}
    </div>
  );
}
