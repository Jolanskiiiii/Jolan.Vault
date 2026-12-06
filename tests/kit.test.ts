import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  bool,
  fail,
  guard,
  isActionError,
  isoDateTime,
  list,
  nullableStr,
  num,
  ok,
  raw,
  str,
  zodIssues,
} from "@/lib/actions/kit";

describe("form data readers", () => {
  const form = new FormData();
  form.set("blank", "   ");
  form.set("name", "  Ada  ");
  form.set("flag", "on");
  form.set("count", "12");
  form.append("tags", "one");
  form.append("tags", " ");
  form.append("tags", "two");

  it("trims and treats whitespace as empty", () => {
    expect(str(form, "name")).toBe("Ada");
    expect(str(form, "blank")).toBe("");
    expect(str(form, "missing")).toBe("");
    expect(nullableStr(form, "blank")).toBeNull();
    expect(nullableStr(form, "name")).toBe("Ada");
  });

  it("keeps raw text untouched for code bodies", () => {
    const code = new FormData();
    code.set("code", "  keep  spaces\n");
    expect(raw(code, "code")).toBe("  keep  spaces\n");
    expect(raw(code, "missing")).toBe("");
  });

  it("reads checkboxes and numbers defensively", () => {
    expect(bool(form, "flag")).toBe(true);
    expect(bool(form, "missing")).toBe(false);
    expect(num(form, "count")).toBe(12);
    expect(num(form, "blank", 5)).toBe(5);
    expect(num(form, "name", 5)).toBe(5);
    expect(list(form, "tags")).toEqual(["one", "two"]);
    expect(list(form, "missing")).toEqual([]);
  });

  it("turns a datetime-local value into a UTC instant", () => {
    const dates = new FormData();
    dates.set("due", "2026-03-04T09:30");
    dates.set("messy", "not a date");
    dates.set("blank", "");
    expect(isoDateTime(dates, "due")).toBe(new Date("2026-03-04T09:30:00").toISOString());
    expect(isoDateTime(dates, "messy")).toBeNull();
    expect(isoDateTime(dates, "blank")).toBeNull();
    expect(isoDateTime(dates, "missing")).toBeNull();
  });
});

describe("action results", () => {
  const schema = z.object({ title: z.string().min(1, "Title is required"), n: z.coerce.number() });

  it("groups validation issues by field", () => {
    const parsed = schema.safeParse({ title: "", n: "abc" });
    expect(parsed.success).toBe(false);
    if (parsed.success) return;
    const issues = zodIssues(parsed.error);
    expect(issues.title).toEqual(["Title is required"]);
    expect(issues.n?.length).toBeGreaterThan(0);
  });

  it("keeps the ok and error shapes disjoint", () => {
    expect(ok()).toEqual({ ok: true, data: undefined });
    expect(ok({ id: "1" })).toEqual({ ok: true, data: { id: "1" } });
    const bad = fail("nope", { title: ["required"] });
    expect(isActionError(bad)).toBe(true);
    expect(isActionError(ok())).toBe(false);
    expect(isActionError(undefined)).toBe(false);
    expect(bad.fieldErrors?.title).toEqual(["required"]);
  });

  it("maps a thrown validation error into field errors", async () => {
    const result = await guard(async () => {
      schema.parse({ title: "", n: 1 });
      return ok();
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toContain("title");
    expect(result.fieldErrors?.title).toEqual(["Title is required"]);
  });

  it("hides an unexpected failure behind generic copy", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await guard(async () => {
      throw new Error("connection string leaked to nobody");
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toBe("Something went wrong saving that change. Try again.");
    expect(result.error).not.toContain("connection");
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it("passes a successful result straight through", async () => {
    await expect(guard(async () => ok("done"))).resolves.toEqual({ ok: true, data: "done" });
  });
});
