import { afterEach, describe, expect, it, vi } from "vitest";
import { buildSession, verifySessionCookie } from "@/lib/auth/session";
import { SESSION_MAX_AGE_SECONDS } from "@/lib/auth/constants";

function segments(value: string) {
  const parts = value.split(".");
  return { body: parts.slice(0, 4), signature: parts[4] };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("session cookie signing", () => {
  it("round-trips the uid and email", () => {
    const { value, maxAge } = buildSession("uid-123", "owner@example.com");
    expect(maxAge).toBe(SESSION_MAX_AGE_SECONDS);

    const payload = verifySessionCookie(value);
    expect(payload).not.toBeNull();
    expect(payload?.uid).toBe("uid-123");
    expect(payload?.email).toBe("owner@example.com");
  });

  it("survives characters that need encoding", () => {
    const { value } = buildSession("uid.7", "first last+tag@example.com");
    expect(verifySessionCookie(value)?.email).toBe("first last+tag@example.com");
  });

  it("rejects a payload signed for a different uid", () => {
    const { value } = buildSession("uid-123", "owner@example.com");
    const { body, signature } = segments(value);
    body[0] = Buffer.from("someone-else", "utf8").toString("base64url");
    expect(verifySessionCookie([...body, signature].join("."))).toBeNull();
  });

  it("rejects a swapped-in email on a valid signature", () => {
    const { value } = buildSession("uid-123", "owner@example.com");
    const { body, signature } = segments(value);
    body[1] = Buffer.from("attacker@example.com", "utf8").toString("base64url");
    expect(verifySessionCookie([...body, signature].join("."))).toBeNull();
  });

  it("rejects an extended expiry", () => {
    const { value } = buildSession("uid-123", "owner@example.com");
    const { body, signature } = segments(value);
    body[3] = String(Number(body[3]) + 60 * 60 * 24 * 365);
    expect(verifySessionCookie([...body, signature].join("."))).toBeNull();
  });

  it("rejects a flipped signature character", () => {
    const { value } = buildSession("uid-123", "owner@example.com");
    const { body, signature } = segments(value);
    const swapped = (signature[0] === "A" ? "B" : "A") + signature.slice(1);
    expect(verifySessionCookie([...body, swapped].join("."))).toBeNull();
  });

  it("rejects malformed input", () => {
    for (const value of ["", "garbage", "a.b.c.d", "....", "a.b.c.d.e.f"]) {
      expect(verifySessionCookie(value)).toBeNull();
    }
  });

  it("rejects a cookie once it ages out", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const { value } = buildSession("uid-123", "owner@example.com");
    expect(verifySessionCookie(value)).not.toBeNull();

    vi.setSystemTime(new Date(Date.parse("2026-01-01T00:00:00Z") + (SESSION_MAX_AGE_SECONDS + 5) * 1000));
    expect(verifySessionCookie(value)).toBeNull();
  });

  it("does not accept a cookie signed with another secret", () => {
    const { value } = buildSession("uid-123", "owner@example.com");
    process.env.SESSION_SECRET = "y".repeat(48);
    try {
      expect(verifySessionCookie(value)).toBeNull();
    } finally {
      process.env.SESSION_SECRET = "x".repeat(48);
    }
  });
});
