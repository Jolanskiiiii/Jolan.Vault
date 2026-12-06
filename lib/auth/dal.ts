import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import { isOwnerEmail } from "@/lib/env";
import { resolveSession, type SessionPayload } from "@/lib/auth/session";

/**
 * `cache()` dedupes one render pass, so a layout and its page do not each pay
 * for a Firebase user lookup. It does not span Server Actions or route
 * handlers, which is why every one of those calls this again.
 */
export const getSessionOwner = cache(async (): Promise<SessionPayload | null> => {
  const payload = await resolveSession();
  if (!payload) return null;
  if (!isOwnerEmail(payload.email)) return null;
  return payload;
});

export async function requireOwner(): Promise<SessionPayload> {
  const owner = await getSessionOwner();
  if (!owner) redirect("/login");
  return owner;
}

export async function requireOwnerApi(): Promise<SessionPayload> {
  const owner = await getSessionOwner();
  if (!owner) throw new UnauthorizedError();
  return owner;
}

export class UnauthorizedError extends Error {
  constructor() {
    super("Unauthorized");
    this.name = "UnauthorizedError";
  }
}
