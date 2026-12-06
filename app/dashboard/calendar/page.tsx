import Link from "next/link";
import type { Route } from "next";
import { CalendarDays, ChevronLeft } from "lucide-react";
import type { Category } from "@/types/models";
import { requireOwner } from "@/lib/auth/dal";
import { getCalendarWindow, listUpcomingEvents } from "@/lib/data/calendar";
import { listCategories } from "@/lib/data/categories";
import { zonedDayBounds } from "@/lib/utils";
import { buttonClasses } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/surface";
import { ErrorState } from "@/components/ui/status";
import { CalendarToolbar } from "@/components/calendar/toolbar";
import { MonthGrid } from "@/components/calendar/month-grid";
import { WeekGrid } from "@/components/calendar/week-grid";
import { Agenda } from "@/components/calendar/agenda";
import { isCalendarView, isDayKey, viewLabel, type CalendarView } from "@/components/calendar/model";

export const metadata = { title: "Calendar" };

type SearchParams = Record<string, string | string[] | undefined>;

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const owner = await requireOwner();
  const params = await searchParams;

  const view: CalendarView = isCalendarView(firstValue(params.view))
    ? (firstValue(params.view) as CalendarView)
    : "month";
  const todayKey = zonedDayBounds(0).key;
  const dateParam = firstValue(params.date);
  const anchorKey = isDayKey(dateParam) ? dateParam : todayKey;

  // A failed read must show an honest ErrorState, never a fabricated grid.
  const window = await getCalendarWindow(owner.uid, view, anchorKey).catch((error: unknown) => {
    console.error("[calendar] window read failed", error);
    return null;
  });
  const categories: Category[] = await listCategories(owner.uid, "event").catch(
    (error: unknown) => {
      console.error("[calendar] category read failed", error);
      return [];
    },
  );
  const upcoming = await listUpcomingEvents(owner.uid, 14, 8).catch(() => []);

  if (!window) {
    return (
      <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        <PageHeader
          title="Calendar"
          description="Events and deadlines, read through Asia/Manila."
        />
        <ErrorState
          title="The calendar could not be read"
          message="Firestore is unreachable or the backend credentials are missing. Nothing here is invented — reload once the workspace backend responds."
          action={
            <Link href={"/dashboard/calendar" as Route} className={buttonClasses("secondary", "sm")}>
              <CalendarDays className="size-3.5" />
              Reload calendar
            </Link>
          }
        />
      </div>
    );
  }

  const selectedDayEvents = window.grouped[anchorKey] ?? [];

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title="Calendar"
        description="Events and deadlines. Click a day to focus it, double-click or press Enter to open the day, and drag an event onto another day to reschedule it."
        actions={
          <Link
            href="/dashboard"
            className={buttonClasses("ghost", "sm")}
          >
            <ChevronLeft className="size-3.5" />
            Overview
          </Link>
        }
      />

      <div className="mt-6">
        <CalendarToolbar view={view} anchorKey={anchorKey} todayKey={todayKey} />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_296px] xl:items-start">
        {view === "month" ? (
          <MonthGrid
            cells={window.cells}
            grouped={window.grouped}
            selectedKey={anchorKey}
            todayKey={todayKey}
            dueIds={window.dueIds}
            categories={categories}
            label={viewLabel("month", anchorKey)}
          />
        ) : (
          <WeekGrid
            days={window.cells}
            grouped={window.grouped}
            todayKey={todayKey}
            selectedKey={anchorKey}
            dueIds={window.dueIds}
            categories={categories}
            view={view === "week" ? "week" : "day"}
          />
        )}

        <Agenda
          dayKey={anchorKey}
          events={selectedDayEvents}
          dueIds={window.dueIds}
          categories={categories}
          upcoming={upcoming}
        />
      </div>
    </div>
  );
}
