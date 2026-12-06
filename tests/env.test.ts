import { afterEach, describe, expect, it } from "vitest";
import { isOwnerEmail, readEnvStatus, readServerEnv } from "@/lib/env";

const PUBLIC_KEYS = [
  "NEXT_PUBLIC_FIREBASE_API_KEY",
  "NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN",
  "NEXT_PUBLIC_FIREBASE_PROJECT_ID",
  "NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET",
  "NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID",
  "NEXT_PUBLIC_FIREBASE_APP_ID",
] as const;

function withEnv(values: Record<string, string | undefined>, run: () => void) {
  const saved = new Map<string, string | undefined>();
  for (const key of Object.keys(values)) saved.set(key, process.env[key]);
  try {
    for (const [key, value] of Object.entries(values)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    run();
  } finally {
    for (const [key, value] of saved) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

function completeConfig(overrides: Record<string, string | undefined> = {}) {
  const base: Record<string, string | undefined> = {};
  for (const key of PUBLIC_KEYS) base[key] = "value";
  return {
    ...base,
    SESSION_SECRET: "z".repeat(40),
    OWNER_EMAILS: "owner@example.com",
    FIREBASE_SERVICE_ACCOUNT_FILE: "secrets/service-account.json",
    ...overrides,
  };
}

describe("environment reporting", () => {
  it("calls a fully configured backend ready", () => {
    withEnv(completeConfig(), () => {
      expect(readEnvStatus()).toEqual({ ready: true, missing: [] });
    });
  });

  it("accepts either service account source alone", () => {
    withEnv(
      completeConfig({
        FIREBASE_SERVICE_ACCOUNT_FILE: undefined,
        FIREBASE_SERVICE_ACCOUNT_JSON: "{...}",
      }),
      () => expect(readEnvStatus().ready).toBe(true),
    );
    withEnv(
      completeConfig({
        FIREBASE_SERVICE_ACCOUNT_FILE: "secrets/x.json",
        FIREBASE_SERVICE_ACCOUNT_JSON: "",
      }),
      () => expect(readEnvStatus().ready).toBe(true),
    );
  });

  it("names a missing public key instead of throwing", () => {
    withEnv(completeConfig({ NEXT_PUBLIC_FIREBASE_APP_ID: undefined }), () => {
      const status = readEnvStatus();
      expect(status.ready).toBe(false);
      expect(status.missing).toContain("NEXT_PUBLIC_FIREBASE_APP_ID");
    });
  });

  it("refuses a short session secret", () => {
    withEnv(completeConfig({ SESSION_SECRET: "short" }), () => {
      expect(readEnvStatus().missing).toContain("SESSION_SECRET");
      expect(() => readServerEnv()).toThrow(/SESSION_SECRET/);
    });
  });

  it("treats an empty owner allowlist as unusable", () => {
    withEnv(completeConfig({ OWNER_EMAILS: "" }), () => {
      expect(readEnvStatus().missing).toContain("OWNER_EMAILS");
    });
  });
});

describe("owner allowlist", () => {
  afterEach(() => {
    process.env.OWNER_EMAILS = "owner@example.com, backup@example.com";
  });

  it("matches case-insensitively and ignores spacing", () => {
    process.env.OWNER_EMAILS = " Owner@Example.com ,second@example.com";
    expect(isOwnerEmail("owner@example.com")).toBe(true);
    expect(isOwnerEmail("second@example.com")).toBe(true);
  });

  it("rejects everyone else, including empty and missing addresses", () => {
    process.env.OWNER_EMAILS = "owner@example.com";
    expect(isOwnerEmail("someone@else.com")).toBe(false);
    expect(isOwnerEmail("")).toBe(false);
    expect(isOwnerEmail(null)).toBe(false);
    expect(isOwnerEmail(undefined)).toBe(false);
  });
});
