"use server";

import { headers } from "next/headers";
import { fail, guard, ok, raw, str, type ActionResult } from "@/lib/actions/kit";
import { clientIp, consume } from "@/lib/auth/rate-limit";
import { CACHE_TAGS, invalidate } from "@/lib/data/tags";
import { getSiteContent } from "@/lib/data/site";
import { createOwned } from "@/lib/data/firestore";
import { contactInputSchema } from "@/lib/validation/entities";
import { COLLECTIONS } from "@/types/models";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_PER_WINDOW = 5;

/**
 * The public form's only write path. It deliberately learns nothing from the
 * request it does not need: the owner id is read from the cached siteContent
 * document, never from a client-supplied field, and no session or cookie is
 * consulted. The rate limit is in-process and therefore a nuisance control —
 * validation, the honeypot and the fixed owner id are what bound the damage.
 */
export async function sendContactMessage(formData: FormData): Promise<ActionResult> {
  return guard(async () => {
    // Hidden-field bot trap: a human never fills "company". A filled trap is
    // answered with the same success shape so a scraper learns nothing.
    if (raw(formData, "company").trim() !== "") return ok();

    const requestIp = await resolveIp();
    const budget = consume(`contact:${requestIp}`, MAX_PER_WINDOW, WINDOW_MS);
    if (!budget.allowed) {
      const minutes = Math.max(1, Math.ceil(budget.retryAfterSeconds / 60));
      return fail(
        `Too many messages from this connection. Try again in about ${minutes} minute${minutes === 1 ? "" : "s"}.`,
      );
    }

    // parse throws ZodError, which guard turns into a field-error map.
    const input = contactInputSchema.parse({
      name: str(formData, "name"),
      email: str(formData, "email"),
      subject: str(formData, "subject"),
      message: raw(formData, "message"),
    });

    // Keyed to the owner recorded on the siteContent document. An empty id
    // means the workspace was never initialised, so the send fails honestly.
    const site = await getSiteContent();
    const ownerId = site.ownerId;
    if (!ownerId) {
      return fail("The inbox is not connected yet. Please use one of the links below instead.");
    }

    await createOwned(COLLECTIONS.messages, ownerId, {
      name: input.name,
      email: input.email,
      subject: input.subject || "",
      message: input.message,
      status: "New",
    });

    invalidate(CACHE_TAGS.messages);
    return ok();
  });
}

/**
 * clientIp takes a Request; inside a Server Action the request headers are
 * already resolved, so a minimal stand-in with the same header view is passed.
 */
async function resolveIp(): Promise<string> {
  const headerStore = await headers();
  return clientIp({ headers: headerStore } as unknown as Request);
}
