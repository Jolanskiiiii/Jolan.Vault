import { z } from "zod";

const emailList = z
  .string()
  .min(1)
  .transform((raw) =>
    raw
      .split(",")
      .map((entry) => entry.trim().toLowerCase())
      .filter((entry) => entry.length > 0),
  )
  .refine((list) => list.length > 0, { message: "At least one owner email is required" })
  .refine(
    (list) => list.every((entry) => z.email().safeParse(entry).success),
    { message: "Every owner email must be a valid address" },
  );

export const publicEnvSchema = z.object({
  NEXT_PUBLIC_FIREBASE_API_KEY: z.string().min(1),
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: z.string().min(1),
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: z.string().min(1),
  NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: z.string().min(1),
  NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: z.string().min(1),
  NEXT_PUBLIC_FIREBASE_APP_ID: z.string().min(1),
});

/** An unset line in .env.local still yields `""`, which is not a missing key. */
function blankAsMissing<T extends z.ZodTypeAny>(schema: T) {
  return z.preprocess(
    (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
    schema.optional(),
  );
}

export const serverEnvSchema = z.object({
  SESSION_SECRET: z.string().min(32, "SESSION_SECRET must be at least 32 characters"),
  OWNER_EMAILS: emailList,
  FIREBASE_SERVICE_ACCOUNT_FILE: blankAsMissing(z.string().min(1)),
  FIREBASE_SERVICE_ACCOUNT_JSON: blankAsMissing(z.string().min(1)),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

function readPublic(): Partial<Record<keyof PublicEnv, string>> {
  return {
    NEXT_PUBLIC_FIREBASE_API_KEY: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    NEXT_PUBLIC_FIREBASE_PROJECT_ID: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    NEXT_PUBLIC_FIREBASE_APP_ID: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  };
}

export type EnvStatus = {
  ready: boolean;
  missing: string[];
};

/**
 * Deliberately non-throwing: a dashboard page has to render an honest
 * "backend not configured" state during a production build instead of
 * crashing the whole route tree.
 */
export function readEnvStatus(): EnvStatus {
  const missing: string[] = [];

  const publicResult = publicEnvSchema.safeParse(readPublic());
  if (!publicResult.success) {
    for (const issue of publicResult.error.issues) {
      missing.push(String(issue.path[0] ?? "public firebase config"));
    }
  }

  const serverResult = serverEnvSchema.safeParse({
    SESSION_SECRET: process.env.SESSION_SECRET,
    OWNER_EMAILS: process.env.OWNER_EMAILS,
    FIREBASE_SERVICE_ACCOUNT_FILE: process.env.FIREBASE_SERVICE_ACCOUNT_FILE,
    FIREBASE_SERVICE_ACCOUNT_JSON: process.env.FIREBASE_SERVICE_ACCOUNT_JSON,
  });
  if (!serverResult.success) {
    for (const issue of serverResult.error.issues) {
      const key = String(issue.path[0] ?? "server config");
      if (!missing.includes(key)) missing.push(key);
    }
  } else if (!serverResult.data.FIREBASE_SERVICE_ACCOUNT_FILE && !serverResult.data.FIREBASE_SERVICE_ACCOUNT_JSON) {
    missing.push("FIREBASE_SERVICE_ACCOUNT_FILE or FIREBASE_SERVICE_ACCOUNT_JSON");
  }

  return { ready: missing.length === 0, missing };
}

export function readPublicEnv(): PublicEnv {
  const parsed = publicEnvSchema.safeParse(readPublic());
  if (!parsed.success) {
    throw new Error(
      `Firebase web config is incomplete: ${parsed.error.issues
        .map((issue) => String(issue.path[0]))
        .join(", ")}. Copy .env.example to .env.local.`,
    );
  }
  return parsed.data;
}

export function readServerEnv(): ServerEnv {
  const parsed = serverEnvSchema.safeParse({
    SESSION_SECRET: process.env.SESSION_SECRET,
    OWNER_EMAILS: process.env.OWNER_EMAILS,
    FIREBASE_SERVICE_ACCOUNT_FILE: process.env.FIREBASE_SERVICE_ACCOUNT_FILE,
    FIREBASE_SERVICE_ACCOUNT_JSON: process.env.FIREBASE_SERVICE_ACCOUNT_JSON,
  });
  if (!parsed.success) {
    throw new Error(
      `Server environment is invalid: ${parsed.error.issues
        .map((issue) => `${String(issue.path[0])}: ${issue.message}`)
        .join("; ")}`,
    );
  }
  return parsed.data;
}

export function ownerEmails(): string[] {
  return readServerEnv().OWNER_EMAILS;
}

export function isOwnerEmail(email: string | undefined | null): boolean {
  if (!email) return false;
  return ownerEmails().includes(email.toLowerCase());
}

export const TIME_ZONE = "Asia/Manila";
