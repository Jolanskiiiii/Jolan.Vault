import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireOwner } from "@/lib/auth/dal";
import { createProject } from "@/lib/actions/projects";
import { listImagePaths, listTechnologies, nextProjectSortOrder } from "@/lib/data/projects";
import { buttonClasses } from "@/components/ui/button";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/surface";
import { ProjectForm } from "@/components/projects/project-form";

export const metadata = { title: "New project" };

export default async function NewProjectPage() {
  const owner = await requireOwner();

  const [sortOrder, technologies, covers] = await Promise.all([
    nextProjectSortOrder(owner.uid),
    listTechnologies(owner.uid),
    listImagePaths(owner.uid),
  ]);

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title="New project"
        description="Everything here is private until you publish it to the portfolio."
        actions={
          <Link href="/dashboard/projects" className={buttonClasses("ghost", "md")}>
            <ArrowLeft className="size-4" />
            Back to projects
          </Link>
        }
      />

      <Card className="mt-6">
        <CardHeader
          title="Project details"
          description="The slug becomes the public address. If it is taken, a number is appended and the save tells you."
        />
        <CardBody>
          <ProjectForm
            action={createProject}
            redirectTo="/dashboard/projects/{id}"
            values={{ status: "Planning", sortOrder }}
            techSuggestions={technologies}
            coverSuggestions={covers}
            submitLabel="Create project"
          />
        </CardBody>
      </Card>
    </div>
  );
}
