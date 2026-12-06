import { describe, expect, it } from "vitest";
import {
  dateKey,
  ensureSlug,
  formatBytes,
  formatDate,
  isExternalUrl,
  parseTags,
  percent,
  plainText,
  slugify,
  zonedDayBounds,
  zonedTimeToIso,
} from "@/lib/utils";

describe("Asia/Manila time handling", () => {
  it("reads a stored UTC instant as Manila wall-clock text", () => {
    // 21:00 UTC on 31 Dec 2025 is 05:00 on 1 Jan 2026 in Manila.
    expect(formatDate("2025-12-31T21:00:00.000Z", "yyyy-MM-dd HH:mm")).toBe("2026-01-01 05:00");
    expect(dateKey("2025-12-31T21:00:00.000Z")).toBe("2026-01-01");
  });

  it("converts the wall-clock time the owner typed back into a UTC instant", () => {
    expect(zonedTimeToIso("2026-01-01", "09:00")).toBe("2026-01-01T01:00:00.000Z");
    expect(zonedTimeToIso("2026-06-15", null)).toBe("2026-06-14T16:00:00.000Z");
  });

  it("bounds a day in the owner's zone rather than the server's", () => {
    const bounds = zonedDayBounds(0);
    expect(bounds.key).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    // Manila has no daylight saving, so a day is always exactly 24 hours here.
    const span =
      new Date(bounds.endIso).getTime() - new Date(bounds.startIso).getTime();
    expect(span).toBe(24 * 60 * 60 * 1000 - 1);
    expect(new Date(bounds.startIso).getUTCHours()).toBe(16);
  });
});

describe("formatBytes", () => {
  it("keeps whole numbers readable at the small end", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(999)).toBe("999 B");
    expect(formatBytes(1024)).toBe("1 KB");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(5 * 1024 ** 3)).toBe("5 GB");
  });

  it("does not produce NaN for a missing or corrupt value", () => {
    expect(formatBytes(null)).toBe("0 B");
    expect(formatBytes(Number.NaN)).toBe("0 B");
  });
});

describe("percent", () => {
  it("clamps instead of overflowing the bar", () => {
    expect(percent(50, 200)).toBe(25);
    expect(percent(300, 100)).toBe(100);
    expect(percent(10, 0)).toBe(0);
  });
});

describe("slugify / ensureSlug", () => {
  it("normalises accents and punctuation", () => {
    expect(slugify("  Héllo,  World! ")).toBe("hello-world");
    expect(slugify("Onikage — Water Spirit")).toBe("onikage-water-spirit");
  });

  it("falls back to the title when the owner leaves the slug empty", () => {
    expect(ensureSlug("", "Quarterly Report")).toBe("quarterly-report");
    expect(ensureSlug("!!!", "fallback title")).toBe("fallback-title");
    expect(ensureSlug("   ", "   ")).toBe("untitled");
  });
});

describe("parseTags", () => {
  it("deduplicates, lowercases and caps the list", () => {
    expect(parseTags("Fire, water , FIRE")).toEqual(["fire", "water"]);
    expect(parseTags(["  TypeScript ", "typescript", ""])).toEqual(["typescript"]);
    expect(parseTags(undefined)).toEqual([]);
  });
});

describe("plainText", () => {
  it("strips markup so a preview can never carry a tag into the DOM", () => {
    expect(plainText("<p>Hello <strong>world</strong></p>")).toBe("Hello world");
    expect(plainText('<img src=x onerror="alert(1)">body')).toBe("body");
    expect(plainText("<script>alert(1)</script>hidden")).toBe("hidden");
  });
});

describe("isExternalUrl", () => {
  it("recognises only http(s) as an outbound link", () => {
    expect(isExternalUrl("https://example.com")).toBe(true);
    expect(isExternalUrl("javascript:alert(1)")).toBe(false);
    expect(isExternalUrl("/projects")).toBe(false);
  });
});
