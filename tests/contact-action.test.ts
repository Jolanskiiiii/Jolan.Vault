import { beforeEach, describe, expect, it, vi } from "vitest";
import { sendContactMessage } from "@/lib/actions/contact";
import { createOwned } from "@/lib/data/firestore";
import { getSiteContent } from "@/lib/data/site";
import { consume } from "@/lib/auth/rate-limit";
import { invalidate } from "@/lib/data/tags";
import { COLLECTIONS } from "@/types/models";

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-forwarded-for": "203.0.113.7" }),
}));

vi.mock("@/lib/auth/rate-limit", () => ({
  clientIp: () => "203.0.113.7",
  consume: vi.fn(() => ({ allowed: true, retryAfterSeconds: 0 })),
}));

vi.mock("@/lib/data/site", () => ({ getSiteContent: vi.fn() }));
vi.mock("@/lib/data/firestore", () => ({
  createOwned: vi.fn(async () => "message-1"),
  // `guard()` compares against this class, so the mock has to provide it.
  NotFoundError: class NotFoundError extends Error {},
}));
vi.mock("@/lib/data/tags", () => ({
  CACHE_TAGS: { messages: "messages" },
  invalidate: vi.fn(),
}));

const create = vi.mocked(createOwned);
const site = vi.mocked(getSiteContent);
const budget = vi.mocked(consume);
const bumpCache = vi.mocked(invalidate);

function message(values: Record<string, string> = {}): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries({
    name: "Ada",
    email: "ada@example.com",
    subject: "A project",
    message: "I would like to talk about the vault build.",
    ...values,
  })) {
    data.set(key, value);
  }
  return data;
}

beforeEach(() => {
  create.mockClear();
  bumpCache.mockClear();
  budget.mockReset().mockReturnValue({ allowed: true, retryAfterSeconds: 0 });
  site.mockReset().mockResolvedValue({ ownerId: "owner-1" } as Awaited<ReturnType<typeof getSiteContent>>);
});

describe("sendContactMessage", () => {
  it("answers a filled honeypot with success and writes nothing", async () => {
    const result = await sendContactMessage(message({ company: "spam-bot-9000" }));
    expect(result.ok).toBe(true);
    expect(create).not.toHaveBeenCalled();
    // The trap fires before the rate limit, so a bot never spends the IP budget.
    expect(budget).not.toHaveBeenCalled();
  });

  it("stores a valid message under the owner recorded on siteContent", async () => {
    const result = await sendContactMessage(message());
    expect(result.ok).toBe(true);
    expect(create).toHaveBeenCalledWith(
      COLLECTIONS.messages,
      "owner-1",
      expect.objectContaining({
        name: "Ada",
        email: "ada@example.com",
        subject: "A project",
        status: "New",
      }),
    );
    expect(bumpCache).toHaveBeenCalled();
  });

  it("never takes an owner id from the posted form", async () => {
    const data = message({ ownerId: "someone-else", status: "Read" });
    await sendContactMessage(data);
    const payload = create.mock.calls[0]?.[2] as Record<string, unknown>;
    expect(payload.ownerId).toBeUndefined();
    expect(payload.status).toBe("New");
  });

  it("fails honestly when the workspace was never initialised", async () => {
    site.mockResolvedValue({ ownerId: "" } as Awaited<ReturnType<typeof getSiteContent>>);
    const result = await sendContactMessage(message());
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toContain("inbox is not connected");
    expect(create).not.toHaveBeenCalled();
  });

  it("reports a wait in whole minutes once the budget is spent", async () => {
    budget.mockReturnValue({ allowed: false, retryAfterSeconds: 90 });
    const result = await sendContactMessage(message());
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toContain("2 minutes");
    expect(create).not.toHaveBeenCalled();
  });

  it("rejects a short message with a field error rather than a guess", async () => {
    const result = await sendContactMessage(message({ message: "hi" }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors?.message).toBeDefined();
    expect(create).not.toHaveBeenCalled();
  });

  it("rejects an address that is not an email", async () => {
    const result = await sendContactMessage(message({ email: "ada at example" }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fieldErrors?.email).toEqual(["Enter a valid email address"]);
  });
});
