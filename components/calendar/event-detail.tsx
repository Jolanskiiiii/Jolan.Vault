"use client";

import { useTransition, useState } from "react";
import { useRouter } from "next/navigation";
import type { Route } from "next";
import Link from "next/link";
import {
  ArrowLeft,
  BellOff,
  BellRing,
  CalendarClock,
  CheckSquare,
  MapPin,
  Move,
  Pencil,
  SquareKanban,
  Tag,
  Trash2,
} from "lucide-react";
import type { CalendarEvent, Category } from "@/types/models";
import { Button, buttonClasses } from "@/components/ui/button";
import { Card, CardBody, CardFooter, CardHeader, Divider } from "@/components/ui/surface";
import { Badge, EmptyState } from "@/components/ui/status";
import { ConfirmDialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { cn, formatDate, formatTime } from "@/lib/utils";
import { deleteEvent, moveEvent, setReminderMinutes } from "@/lib/actions/calendar";
import { EventForm } from "@/components/calendar/event-form";
import {
  endDayKeyOf,
  eventToFormValues,
  fullDayLabel,
  reminderLeadLabel,
  startDayKeyOf,
} from "@/components/calendar/model";

export function EventDetail({
  event,
  categories,
  projectTitle,
  taskTitle,
  dueSoon,
  dayEvents,
}: {
  event: CalendarEvent;
  categories: Category[];
  projectTitle: string | null;
  taskTitle: string | null;
  dueSoon: boolean;
  dayEvents: CalendarEvent[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [moveDate, setMoveDate] = useState(startDayKeyOf(event));
  const [isPending, startTransition] = useTransition();

  const category = categories.find((entry) => entry.id === event.categoryId) ?? null;
  const startKey = startDayKeyOf(event);

  function runDelete() {
    startTransition(async () => {
      const result = await deleteEvent(event.id);
      if (result.ok) {
        toast.notify("success", "Event deleted");
        router.push("/dashboard/calendar" as Route);
      } else {
        toast.notify("error", "Could not delete the event", result.error);
        setConfirmOpen(false);
      }
    });
  }

  function submitMove(moveForm: React.FormEvent<HTMLFormElement>) {
    moveForm.preventDefault();
    startTransition(async () => {
      const result = await moveEvent(event.id, moveDate);
      if (result.ok) {
        toast.notify("success", "Event rescheduled", `Moved to ${fullDayLabel(moveDate)} — the wall-clock time stayed the same.`);
        router.refresh();
      } else {
        toast.notify("error", "Could not move the event", result.error);
      }
    });
  }

  function changeReminder(value: string) {
    const minutes = value === "" ? null : Number(value);
    startTransition(async () => {
      const result = await setReminderMinutes(event.id, minutes);
      if (result.ok) {
        toast.notify(
          "success",
          minutes === null ? "Reminder cleared" : `Reminder set to ${reminderLeadLabel(minutes)}`,
          "In-app highlight only — nothing is sent.",
        );
        router.refresh();
      } else {
        toast.notify("error", "Could not update the reminder", result.error);
      }
    });
  }

  const reminderMinutes = event.reminderMinutes;
  const isPreset =
    reminderMinutes != null && ["5", "15", "30", "60", "1440"].includes(String(reminderMinutes));
  const reminderValue = reminderMinutes == null ? "" : isPreset ? String(reminderMinutes) : "custom";

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_296px]">
      <div className="flex flex-col gap-4">
        <Card>
          <CardHeader
            title={event.title}
            description={
              event.allDay
                ? `All day · ${formatDate(event.startAt, "EEEE, d MMMM yyyy")}${startDayKeyOf(event) !== endDayKeyOf(event) ? ` – ${formatDate(event.endAt, "d MMMM yyyy")}` : ""}`
                : `${formatTime(event.startAt)} – ${formatTime(event.endAt)} · ${formatDate(event.startAt, "EEEE, d MMMM yyyy")}`
            }
            actions={
              editing ? null : (
                <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
                  <Pencil className="size-3.5" />
                  Edit
                </Button>
              )
            }
          />
          {editing ? (
            <CardBody>
              <EventForm
                mode="edit"
                eventId={event.id}
                categories={categories}
                projectOptions={projectTitle ? [{ value: event.projectId ?? "", label: projectTitle }] : []}
                taskOptions={taskTitle ? [{ value: event.taskId ?? "", label: taskTitle }] : []}
                defaults={eventToFormValues(event)}
                onDone={() => setEditing(false)}
                onCancel={() => setEditing(false)}
              />
            </CardBody>
          ) : (
            <>
              <CardBody className="flex flex-col gap-4">
                {event.description ? (
                  <p className="whitespace-pre-line text-sm leading-relaxed text-foreground-muted">
                    {event.description}
                  </p>
                ) : (
                  <p className="text-sm text-foreground-subtle">No notes on this event.</p>
                )}

                <dl className="grid gap-3 text-sm sm:grid-cols-2">
                  <DetailLine icon={MapPin} label="Location" value={event.location || "Not set"} />
                  <DetailLine
                    icon={Tag}
                    label="Category"
                    value={
                      category ? (
                        <Badge tone="accent">{category.name}</Badge>
                      ) : (
                        "Uncategorised"
                      )
                    }
                  />
                  <DetailLine
                    icon={SquareKanban}
                    label="Project"
                    value={
                      projectTitle && event.projectId ? (
                        <Link
                          href={`/dashboard/projects/${event.projectId}` as Route}
                          className="text-accent underline underline-offset-2"
                        >
                          {projectTitle}
                        </Link>
                      ) : (
                        "Not linked"
                      )
                    }
                  />
                  <DetailLine
                    icon={CheckSquare}
                    label="Task"
                    value={
                      taskTitle && event.taskId ? (
                        <Link
                          href={`/dashboard/tasks/${event.taskId}` as Route}
                          className="text-accent underline underline-offset-2"
                        >
                          {taskTitle}
                        </Link>
                      ) : (
                        "Not linked"
                      )
                    }
                  />
                </dl>

                <Divider />

                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-2 text-sm text-foreground-muted">
                    {reminderMinutes == null ? (
                      <BellOff className="size-4 text-foreground-subtle" />
                    ) : (
                      <BellRing className={cn("size-4", dueSoon ? "text-warning" : "text-foreground-subtle")} />
                    )}
                    Reminder
                  </span>
                  <select
                    aria-label="Reminder lead time"
                    value={reminderValue}
                    disabled={isPending}
                    onChange={(change) => changeReminder(change.target.value)}
                    className="h-9 rounded-sm border border-border bg-surface px-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-1"
                  >
                    {REMINDER_DETAIL_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                    {!isPreset && reminderMinutes != null ? (
                      <option value="custom">{reminderLeadLabel(reminderMinutes)}</option>
                    ) : null}
                  </select>
                  {reminderMinutes != null ? (
                    dueSoon ? (
                      <Badge tone="warning">
                        <BellRing className="size-3" aria-hidden />
                        Reminder window open — due soon
                      </Badge>
                    ) : (
                      <span className="text-xs text-foreground-subtle">
                        Highlighted in the grid from {reminderLeadLabel(reminderMinutes)} start until it ends.
                      </span>
                    )
                  ) : (
                    <span className="text-xs text-foreground-subtle">No lead time set.</span>
                  )}
                </div>
                <p className="text-xs leading-relaxed text-foreground-subtle">
                  This workspace has no background worker, cron or push service: a reminder is an
                  in-app “due soon” marker only and nothing is ever sent.
                </p>
              </CardBody>

              <CardFooter className="justify-between">
                <form onSubmit={submitMove} className="flex flex-wrap items-end gap-2">
                  <label className="flex flex-col gap-1 text-xs text-foreground-muted">
                    <span className="inline-flex items-center gap-1.5">
                      <Move className="size-3.5" aria-hidden />
                      Move to day (keyboard path for drag-and-drop)
                    </span>
                    <input
                      type="date"
                      value={moveDate}
                      onChange={(change) => setMoveDate(change.target.value)}
                      className="h-9 rounded-sm border border-border bg-surface px-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-1"
                    />
                  </label>
                  <Button type="submit" variant="secondary" size="sm" isPending={isPending}>
                    Reschedule
                  </Button>
                </form>
                <Button variant="danger" size="sm" onClick={() => setConfirmOpen(true)} disabled={isPending}>
                  <Trash2 className="size-3.5" />
                  Delete
                </Button>
              </CardFooter>
            </>
          )}
        </Card>

        <ConfirmDialog
          open={confirmOpen}
          title="Delete this event?"
          confirmLabel="Delete event"
          isPending={isPending}
          onCancel={() => setConfirmOpen(false)}
          onConfirm={runDelete}
          body={
            <>
              <p>
                <span className="font-medium text-foreground">{event.title}</span> on{" "}
                {fullDayLabel(startKey)} will be removed permanently. There is no undo.
              </p>
            </>
          }
        />
      </div>

      <aside className="flex flex-col gap-4">
        <Link
          href={`/dashboard/calendar?view=day&date=${startKey}` as Route}
          className={buttonClasses("secondary", "sm", "justify-start")}
        >
          <ArrowLeft className="size-3.5" />
          See {fullDayLabel(startKey).split(",")[0]} day view
        </Link>

        <Card>
          <CardHeader title="Also on this day" description={fullDayLabel(startKey)} />
          <CardBody className="p-0">
            {dayEvents.length <= 1 ? (
              <EmptyState
                className="m-4 border-0 py-8"
                icon={CalendarClock}
                title="Only this event"
                description="The rest of the day is clear."
              />
            ) : (
              <ul className="divide-y divide-border">
                {dayEvents
                  .filter((other) => other.id !== event.id)
                  .map((other) => (
                    <li key={other.id}>
                      <Link
                        href={`/dashboard/calendar/${other.id}` as Route}
                        className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm text-foreground-muted hover:bg-surface-hover hover:text-foreground"
                      >
                        <span className="truncate">{other.title}</span>
                        <span className="shrink-0 text-xs tabular-nums">
                          {other.allDay ? "All day" : formatTime(other.startAt)}
                        </span>
                      </Link>
                    </li>
                  ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </aside>
    </div>
  );
}

const REMINDER_DETAIL_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "", label: "No reminder" },
  { value: "5", label: "5 minutes before" },
  { value: "15", label: "15 minutes before" },
  { value: "30", label: "30 minutes before" },
  { value: "60", label: "1 hour before" },
  { value: "1440", label: "1 day before" },
];

function DetailLine({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-2">
      <Icon className="mt-0.5 size-4 shrink-0 text-foreground-subtle" aria-hidden />
      <div className="min-w-0">
        <dt className="text-xs uppercase tracking-wide text-foreground-subtle">{label}</dt>
        <dd className="mt-0.5 text-foreground">{value}</dd>
      </div>
    </div>
  );
}
