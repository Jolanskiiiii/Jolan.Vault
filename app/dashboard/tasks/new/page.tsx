import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireOwner } from "@/lib/auth/dal";
import { createTask } from "@/lib/actions/tasks";
import { listProjectOptions } from "@/lib/data/projects";
import { listParentOptions, listTags } from "@/lib/data/tasks";
import { buttonClasses } from "@/components/ui/button";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/surface";
import { TaskForm } from "@/components/tasks/task-form";

export const metadata = { title: "New task" };

type SearchParams = Record<string, string | string[] | undefined>;

function one(params: SearchParams, key: string): string {
  const value = params[key];
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

export default async function NewTaskPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const owner = await requireOwner();
  const params = await searchParams;

  const projectId = one(params, "project");
  const parentTaskId = one(params, "parent");

  // One projects read feeds both the picker and the parent list's context line,
  // so the two can never disagree about what a project is called.
  const projects = await listProjectOptions(owner.uid);
  const titles = Object.fromEntries(projects.map((project) => [project.id, project.title]));
  const [parents, tagRows] = await Promise.all([
    listParentOptions(owner.uid, titles),
    listTags(owner.uid),
  ]);
  const tags = tagRows.map((entry) => entry.tag);

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title="New task"
        description="A task is one piece of work. Leave the project empty to keep it out of any project's progress."
        actions={
          <Link href="/dashboard/tasks" className={buttonClasses("ghost", "md")}>
            <ArrowLeft className="size-4" />
            Back to tasks
          </Link>
        }
      />

      <Card className="mt-6">
        <CardHeader
          title="Task details"
          description="A new task joins the bottom of its board column and can be dragged from there."
        />
        <CardBody>
          <TaskForm
            action={createTask}
            redirectTo="/dashboard/tasks/{id}"
            values={{
              projectId: projects.some((project) => project.id === projectId) ? projectId : "",
              parentTaskId: parents.some((parent) => parent.id === parentTaskId) ? parentTaskId : "",
              status: "ToDo",
            }}
            projectOptions={projects}
            parentOptions={parents}
            tagSuggestions={tags}
            submitLabel="Create task"
          />
        </CardBody>
      </Card>
    </div>
  );
}
