import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, ChevronLeft } from "lucide-react";
import type { Route } from "next";
import { requireOwner } from "@/lib/auth/dal";
import { getOwned } from "@/lib/data/firestore";
import { listCategories } from "@/lib/data/categories";
import {
  listEventsForDay,
  reminderDueIds,
} from "@/lib/data/calendar";
import { COLLECTIONS, type CalendarEvent, type Project, type Task } from "@/types/models";
import { buttonClasses } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/status";
import { PageHeader } from "@/components/ui/surface";
import { EventDetail } from "@/components/calendar/event-detail";
import { startDayKeyOf } from "@/components/calendar/model";

export const metadata = { title: "Event" };

export default async function EventDetailPage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const owner = await requireOwner();
  const { eventId } = await params;

  let event: CalendarEvent | null;
  try {
    event = await getOwned<CalendarEvent>(COLLECTIONS.events, eventId, owner.uid);
  } catch (error) {
    console.error("[calendar] event read failed", error);
    return (
      <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        <PageHeader title="Event" />
        <ErrorState
          title="The event could not be read"
          message="Firestore is unreachable or the backend credentials are missing. Reload once the workspace backend responds."
          action={
            <Link href={"/dashboard/calendar" as Route} className={buttonClasses("secondary", "sm")}>
              <CalendarDays className="size-3.5" />
              Back to calendar
            </Link>
          }
        />
      </div>
    );
  }
  if (!event) notFound();

  const startKey = startDayKeyOf(event);

  // Linked titles come from other modules' collections, read owner-scoped
  // through the shared data layer rather than their (absent) lib modules.
  const [categories, project, task, dayEvents] = await Promise.all([
    listCategories(owner.uid, "event").catch(() => []),
    event.projectId
      ? getOwned<Project>(COLLECTIONS.projects, event.projectId, owner.uid).catch(() => null)
      : Promise.resolve(null),
    event.taskId
      ? getOwned<Task>(COLLECTIONS.tasks, event.taskId, owner.uid).catch(() => null)
      : Promise.resolve(null),
    listEventsForDay(owner.uid, startKey).catch(() => []),
  ]);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title={event.title}
        description="One event, its links, and its in-app reminder marker."
        actions={
          <Link href={"/dashboard/calendar" as Route} className={buttonClasses("ghost", "sm")}>
            <ChevronLeft className="size-3.5" />
            Calendar
          </Link>
        }
      />

      <div className="mt-6">
        <EventDetail
          event={event}
          categories={categories}
          projectTitle={project?.title ?? null}
          taskTitle={task?.title ?? null}
          dueSoon={reminderDueIds([event]).includes(event.id)}
          dayEvents={dayEvents}
        />
      </div>

      <p className="mt-6">
        <Link
          href={`/dashboard/calendar?view=day&date=${startKey}` as Route}
          className="text-xs text-foreground-muted underline underline-offset-2 hover:text-accent"
        >
          Open the day this event sits in
        </Link>
      </p>
    </div>
  );
}
