import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireOwner } from "@/lib/auth/dal";
import { listCategories } from "@/lib/data/categories";
import { listFileOptions } from "@/lib/data/learning";
import { Card, CardBody, PageHeader } from "@/components/ui/surface";
import { ErrorState } from "@/components/ui/status";
import { ResourceForm } from "@/components/learning/resource-form";
import { COLLECTIONS } from "@/types/models";

export const metadata = { title: "New resource" };

export default async function NewResourcePage() {
  const owner = await requireOwner();

  let categories: Awaited<ReturnType<typeof listCategories>> | null = null;
  let files: Awaited<ReturnType<typeof listFileOptions>> | null = null;
  try {
    [categories, files] = await Promise.all([
      listCategories(owner.uid, "resource"),
      listFileOptions(owner.uid),
    ]);
  } catch (error) {
    console.error(`[learning] ${COLLECTIONS.resources} new-page read failed`, error);
  }

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title="New resource"
        description="Add a course, article, book or reference to the Learning Hub. Files stay in My Vault — this only links to them."
      />
      <Link
        href="/dashboard/learning"
        className="mt-4 inline-flex items-center gap-1.5 text-sm text-foreground-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        <ArrowLeft className="size-4" aria-hidden /> Back to the hub
      </Link>

      {!categories || !files ? (
        <ErrorState
          className="mt-6"
          title="The form could not be prepared"
          message="Categories and vault files could not be loaded, so the form has nothing to offer yet. Nothing was changed."
        />
      ) : (
        <Card className="mt-6">
          <CardBody>
            <ResourceForm
              ownerId={owner.uid}
              categories={categories}
              files={files.map((file) => ({ id: file.id, name: file.name }))}
              submitLabel="Save resource"
            />
          </CardBody>
        </Card>
      )}
    </div>
  );
}
