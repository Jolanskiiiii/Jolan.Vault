"use client";

import { useActionState, useState } from "react";
import { BellRing, Save } from "lucide-react";
import type { Category } from "@/types/models";
import { Button } from "@/components/ui/button";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/form";
import { ErrorState } from "@/components/ui/status";
import { useToast } from "@/components/ui/toast";
import { createEvent, updateEvent } from "@/lib/actions/calendar";
import {
  REMINDER_CHOICES,
  type EventFormState,
  type EventFormValues,
  type Option,
} from "@/components/calendar/model";

export function EventForm({
  mode,
  eventId,
  categories,
  projectOptions,
  taskOptions,
  defaults,
  onDone,
  onCancel,
}: {
  mode: "create" | "edit";
  eventId?: string;
  categories: Category[];
  projectOptions: Option[];
  taskOptions: Option[];
  defaults: EventFormValues;
  onDone?: () => void;
  onCancel?: () => void;
}) {
  const toast = useToast();
  const [allDay, setAllDay] = useState(defaults.allDay);
  const [reminderChoice, setReminderChoice] = useState(defaults.reminderChoice);

  const action =
    mode === "create"
      ? createEvent
      : async (_previous: EventFormState, formData: FormData): Promise<EventFormState> => {
          if (!eventId) return { error: "This event has no id to save against." };
          const result = await updateEvent(eventId, formData);
          if (result.ok) {
            toast.notify("success", "Event updated");
            onDone?.();
            return { ok: true };
          }
          return { error: result.error, fieldErrors: result.fieldErrors };
        };

  const [state, formAction, isPending] = useActionState(action, null);
  const errors = state?.fieldErrors ?? {};

  // Schema paths speak instants; the form speaks date + time components.
  const startError = firstMessage(errors.startDate, errors.startAt);
  const endError = firstMessage(errors.endDate, errors.endAt);
  const reminderError = firstMessage(errors.reminderCustom, errors.reminderChoice, errors.reminderMinutes);

  return (
    <form action={formAction} className="flex flex-col gap-5">
      {state?.error ? <ErrorState title="The event was not saved" message={state.error} /> : null}

      <Input
        label="Title"
        name="title"
        required
        maxLength={160}
        placeholder="What is happening?"
        defaultValue={defaults.title}
        error={errors.title?.[0]}
      />

      <Textarea
        label="Description"
        name="description"
        rows={4}
        maxLength={4000}
        placeholder="Notes, agenda, links — anything worth keeping with the event."
        defaultValue={defaults.description}
        error={errors.description?.[0]}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Starts"
          type="date"
          name="startDate"
          required
          defaultValue={defaults.startDate}
          error={startError}
        />
        {!allDay ? (
          <Input
            label="Start time (Manila)"
            type="time"
            name="startTime"
            required
            defaultValue={defaults.startTime}
            error={errors.startTime?.[0]}
            hint="Stored as a UTC instant for Asia/Manila."
          />
        ) : (
          <p className="self-end pb-2 text-xs text-foreground-muted">
            All-day: starts at 00:00 and ends at the close of the end date, Asia/Manila.
          </p>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Ends"
          type="date"
          name="endDate"
          defaultValue={defaults.endDate}
          error={endError}
          hint="Leave on the start date for a single-day event."
        />
        {!allDay ? (
          <Input
            label="End time (Manila)"
            type="time"
            name="endTime"
            defaultValue={defaults.endTime}
            error={errors.endTime?.[0]}
            hint="Empty means one hour after the start."
          />
        ) : (
          <p className="self-end pb-2 text-xs text-foreground-muted">
            End an all-day event on a later date to span several days.
          </p>
        )}
      </div>

      <Checkbox
        label="All day"
        name="allDay"
        defaultChecked={defaults.allDay}
        onChange={(change) => setAllDay(change.target.checked)}
        hint="Occupy whole days instead of clock times."
      />

      <Input
        label="Location"
        name="location"
        maxLength={200}
        placeholder="Room, address, or a call link"
        defaultValue={defaults.location}
        error={errors.location?.[0]}
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <Select
          label="Category"
          name="categoryId"
          defaultValue={defaults.categoryId}
          error={errors.categoryId?.[0]}
          options={[
            { value: "", label: "No category" },
            ...categories.map((category) => ({ value: category.id, label: category.name })),
          ]}
        />
        <Select
          label="Project"
          name="projectId"
          defaultValue={defaults.projectId}
          error={errors.projectId?.[0]}
          options={[{ value: "", label: "Not linked" }, ...projectOptions]}
          hint="Optional link to a project."
        />
        <Select
          label="Task"
          name="taskId"
          defaultValue={defaults.taskId}
          error={errors.taskId?.[0]}
          options={[{ value: "", label: "Not linked" }, ...taskOptions]}
          hint="Optional link to a task."
        />
      </div>

      <div className="grid items-start gap-4 sm:grid-cols-2">
        <Select
          label="Reminder"
          name="reminderChoice"
          value={reminderChoice}
          onChange={(change) => setReminderChoice(change.target.value)}
          options={REMINDER_CHOICES}
          error={errors.reminderChoice?.[0]}
          hint={
            <span className="inline-flex items-center gap-1">
              <BellRing className="size-3" aria-hidden />
              Nothing is sent anywhere — an open reminder window only highlights the event in-app.
            </span>
          }
        />
        {reminderChoice === "custom" ? (
          <Input
            label="Lead time in minutes"
            type="number"
            name="reminderCustom"
            min={0}
            max={43200}
            step={1}
            defaultValue={defaults.reminderCustom}
            error={reminderError}
            hint="Whole minutes, 0 to 43200 (30 days)."
          />
        ) : null}
      </div>

      <div className="flex items-center justify-end gap-3">
        {onCancel ? (
          <Button variant="secondary" onClick={onCancel} disabled={isPending}>
            Cancel
          </Button>
        ) : null}
        <Button type="submit" isPending={isPending}>
          <Save className="size-4" />
          {isPending ? "Saving" : mode === "create" ? "Create event" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}

function firstMessage(...candidates: Array<string[] | undefined>): string | undefined {
  for (const candidate of candidates) {
    if (candidate?.[0]) return candidate[0];
  }
  return undefined;
}
