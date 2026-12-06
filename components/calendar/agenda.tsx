import Link from "next/link";
import type { Route } from "next";
import { ArrowRight, Bell, CalendarDays, MapPin } from "lucide-react";
import type { CalendarEvent, Category } from "@/types/models";
import { cn, formatTime } from "@/lib/utils";
import { buttonClasses } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/surface";
import { Badge, EmptyState } from "@/components/ui/status";
import { fullDayLabel, shortDayLabel, startDayKeyOf } from "@/components/calendar/model";

/**
 * The side rail. A Server Component on purpose: the rail only lists what the
 * page already read, so none of its markup ships interactive JavaScript.
 */
export function Agenda({
  dayKey,
  events,
  dueIds,
  categories,
  upcoming,
}: {
  dayKey: string;
  events: CalendarEvent[];
  dueIds: string[];
  categories: Category[];
  upcoming: CalendarEvent[];
}) {
  const dueSet = new Set(dueIds);
  const categoryById = new Map(categories.map((category) => [category.id, category]));

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader
          title="Agenda"
          description={fullDayLabel(dayKey)}
          actions={
            <span className="text-xs tabular-nums text-foreground-muted">
              {events.length === 0
                ? "clear"
                : `${events.length} event${events.length === 1 ? "" : "s"}`}
            </span>
          }
        />
        <CardBody className="p-0">
          {events.length === 0 ? (
            <EmptyState
              className="m-4"
              icon={CalendarDays}
              title="Nothing scheduled"
              description={`No events on ${shortDayLabel(dayKey)}.`}
              action={
                <Link
                  href={`/dashboard/calendar/new?date=${dayKey}` as Route}
                  className={buttonClasses("secondary", "sm")}
                >
                  Add event
                </Link>
              }
            />
          ) : (
            <ul className="divide-y divide-border">
              {events.map((event) => (
                <AgendaRow
                  key={event.id}
                  event={event}
                  dayKey={dayKey}
                  category={categoryById.get(event.categoryId ?? "")}
                  dueSoon={dueSet.has(event.id)}
                />
              ))}
            </ul>
          )}
        </CardBody>
      </Card>

      {upcoming.length > 0 ? (
        <Card>
          <CardHeader title="Next two weeks" description="Events starting ahead of you" />
          <CardBody className="p-0">
            <ul className="divide-y divide-border">
              {upcoming.map((event) => (
                <AgendaRow
                  key={`upcoming-${event.id}`}
                  event={event}
                  category={categoryById.get(event.categoryId ?? "")}
                />
              ))}
            </ul>
          </CardBody>
        </Card>
      ) : null}
    </div>
  );
}

function AgendaRow({
  event,
  dayKey,
  category,
  dueSoon = false,
}: {
  event: CalendarEvent;
  dayKey?: string;
  category: Category | undefined;
  dueSoon?: boolean;
}) {
  const continues = dayKey ? startDayKeyOf(event) !== dayKey : false;
  const range = event.allDay
    ? "All day"
    : `${formatTime(event.startAt)} – ${formatTime(event.endAt)}`;

  return (
    <li>
      <Link
        href={`/dashboard/calendar/${event.id}` as Route}
        className="group flex items-start gap-3 px-4 py-3 transition-colors duration-150 hover:bg-surface-hover"
      >
        <span className="mt-0.5 w-16 shrink-0">
          <span className="block text-xs tabular-nums text-foreground">{range}</span>
          <span className="mt-0.5 block text-[10px] uppercase tracking-wide text-foreground-subtle">
            {dayKey
              ? continues
                ? `from ${shortDayLabel(startDayKeyOf(event))}`
                : shortDayLabel(dayKey)
              : shortDayLabel(startDayKeyOf(event))}
          </span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm text-foreground">{event.title}</span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
            {category ? <Badge tone="accent">{category.name}</Badge> : null}
            {event.location ? (
              <span className="inline-flex items-center gap-1 text-xs text-foreground-muted">
                <MapPin className="size-3" aria-hidden />
                <span className="truncate">{event.location}</span>
              </span>
            ) : null}
            {dueSoon ? (
              <span className="inline-flex items-center gap-1 text-xs text-warning">
                <Bell className="size-3" aria-hidden />
                Due soon
              </span>
            ) : null}
          </span>
        </span>
        <ArrowRight
          className={cn(
            "mt-1 size-3.5 shrink-0 text-foreground-subtle opacity-0 transition-opacity duration-150 group-hover:opacity-100",
          )}
          aria-hidden
        />
      </Link>
    </li>
  );
}
