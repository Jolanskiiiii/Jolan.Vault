import { describe, expect, it } from "vitest";
import { composeEventInput } from "@/lib/calendar/compose";
import { isDayKey } from "@/components/calendar/model";

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

const timed = form({
  title: "Client call",
  startDate: "2026-03-05",
  startTime: "09:00",
  endDate: "2026-03-05",
  endTime: "09:30",
});

describe("composeEventInput", () => {
  it("reads a wall-clock time as Asia/Manila, not as server time", () => {
    const composed = composeEventInput(timed);
    expect(composed.ok).toBe(true);
    if (!composed.ok) return;
    // 09:00 PDT is UTC+8, so the stored instant is 01:00Z the same day.
    expect(composed.input.startAt).toBe("2026-03-05T01:00:00.000Z");
    expect(composed.input.endAt).toBe("2026-03-05T01:30:00.000Z");
  });

  it("defaults a missing end time to one hour after the start", () => {
    const composed = composeEventInput(
      form({ title: "Focus block", startDate: "2026-03-05", startTime: "14:00" }),
    );
    expect(composed.ok).toBe(true);
    if (!composed.ok) return;
    expect(composed.input.endAt).toBe("2026-03-05T07:00:00.000Z");
  });

  it("spans an all-day event across the Manila day bounds", () => {
    const composed = composeEventInput(
      form({ title: "Leave", startDate: "2026-03-05", endDate: "2026-03-05", allDay: "on" }),
    );
    expect(composed.ok).toBe(true);
    if (!composed.ok) return;
    expect(composed.input.allDay).toBe(true);
    expect(composed.input.startAt).toBe("2026-03-04T16:00:00.000Z");
    expect(composed.input.endAt).toBe("2026-03-05T15:59:59.999Z");
  });

  it("rejects an inverted range instead of silently swapping the endpoints", () => {
    const composed = composeEventInput(
      form({
        title: "Backwards",
        startDate: "2026-03-05",
        startTime: "10:00",
        endDate: "2026-03-05",
        endTime: "09:00",
      }),
    );
    expect(composed.ok).toBe(false);
    if (composed.ok) return;
    expect(composed.state?.error).toBe("The event must end after it starts.");
    expect(composed.state?.fieldErrors?.endDate).toEqual(["The end must come after the start."]);
  });

  it("keeps an end on a later day valid", () => {
    const composed = composeEventInput(
      form({
        title: "Trip",
        startDate: "2026-03-05",
        startTime: "22:00",
        endDate: "2026-03-06",
        endTime: "06:00",
      }),
    );
    expect(composed.ok).toBe(true);
  });

  it("requires a start time unless the event is all-day", () => {
    const composed = composeEventInput(form({ title: "No time", startDate: "2026-03-05" }));
    expect(composed.ok).toBe(false);
    if (composed.ok) return;
    expect(composed.state?.fieldErrors?.startTime).toEqual(["Required for timed events."]);
  });

  it("refuses a clock value the browser would never send", () => {
    const composed = composeEventInput(
      form({ title: "Bad clock", startDate: "2026-03-05", startTime: "25:00" }),
    );
    expect(composed.ok).toBe(false);
    if (composed.ok) return;
    expect(composed.state?.fieldErrors?.startTime).toEqual(["Use HH:mm."]);
  });

  it("points schema complaints at the date field the owner sees", () => {
    const composed = composeEventInput(
      form({ title: "Ok", startDate: "2026-13-40", startTime: "09:00" }),
    );
    expect(composed.ok).toBe(false);
    if (composed.ok) return;
    expect(composed.state?.fieldErrors?.startDate).toBeDefined();
    expect(composed.state?.fieldErrors?.startAt).toBeUndefined();
  });

  it("bounds a custom reminder to whole minutes", () => {
    const composed = composeEventInput(
      form({
        title: "Reminder",
        startDate: "2026-03-05",
        startTime: "09:00",
        endDate: "2026-03-05",
        endTime: "09:30",
        reminderChoice: "custom",
        reminderCustom: "-5",
      }),
    );
    expect(composed.ok).toBe(false);
    if (composed.ok) return;
    expect(composed.state?.fieldErrors?.reminderCustom).toBeDefined();
  });
});

describe("isDayKey", () => {
  it("accepts a real calendar day", () => {
    expect(isDayKey("2028-02-29")).toBe(true);
    expect(isDayKey("2026-03-05")).toBe(true);
  });

  it("rejects an impossible day that still matches the shape", () => {
    expect(isDayKey("2026-13-40")).toBe(false);
    expect(isDayKey("2025-02-29")).toBe(false);
    expect(isDayKey("2026-00-10")).toBe(false);
  });

  it("rejects anything that is not a day string", () => {
    expect(isDayKey("2026-3-5")).toBe(false);
    expect(isDayKey("")).toBe(false);
    expect(isDayKey(undefined)).toBe(false);
  });
});
