import Link from "next/link";
import type { Route } from "next";
import { ChevronLeft } from "lucide-react";
import { requireOwner } from "@/lib/auth/dal";
import { listOwned } from "@/lib/data/firestore";
import { listCategories } from "@/lib/data/categories";
import { zonedDayBounds } from "@/lib/utils";
import { COLLECTIONS, type Project, type Task } from "@/types/models";
import { buttonClasses } from "@/components/ui/button";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/surface";
import { EventForm } from "@/components/calendar/event-form";
import { isDayKey, makeDefaultEventValues } from "@/components/calendar/model";

export const metadata = { title: "New event" };

type SearchParams = Record<string, string | string[] | undefined>;

export default async function NewEventPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const owner = await requireOwner();
  const params = await searchParams;
  const dateParam = Array.isArray(params.date) ? params.date[0] : params.date;
  const todayKey = zonedDayBounds(0).key;
  const defaultDateKey = isDayKey(dateParam) ? dateParam : todayKey;

  // Cross-module links are read straight through the owner-scoped data layer
  // (the tasks/projects lib modules belong to other builders). A failed side
  // read costs the dropdown choices, not the form.
  const [categories, projects, tasks] = await Promise.all([
    listCategories(owner.uid, "event").catch((error: unknown) => {
      console.error("[calendar] category read failed", error);
      return [];
    }),
    listOwned<Project>(COLLECTIONS.projects, owner.uid, {
      orderBy: "updatedAt",
      descending: true,
      limit: 100,
    })
      .then((page) => page.rows)
      .catch(() => []),
    listOwned<Task>(COLLECTIONS.tasks, owner.uid, {
      orderBy: "updatedAt",
      descending: true,
      limit: 100,
    })
      .then((page) => page.rows)
      .catch(() => []),
  ]);

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title="New event"
        description="Dates and times are entered as Asia/Manila wall-clock and stored as UTC instants."
        actions={
          <Link href={"/dashboard/calendar" as Route} className={buttonClasses("ghost", "sm")}>
            <ChevronLeft className="size-3.5" />
            Back to calendar
          </Link>
        }
      />

      <Card className="mt-6">
        <CardHeader
          title="Event details"
          description="All-day events span whole days in Manila; timed events keep their clock time even when the server runs in UTC."
        />
        <CardBody>
          <EventForm
            mode="create"
            categories={categories}
            projectOptions={projects.map((project) => ({ value: project.id, label: project.title }))}
            taskOptions={tasks.map((task) => ({ value: task.id, label: task.title }))}
            defaults={makeDefaultEventValues(defaultDateKey)}
          />
        </CardBody>
      </Card>
    </div>
  );
}
