import { NextResponse } from "next/server";
import { FirebaseConfigError, authAdmin } from "@/lib/firebase/admin";
import { isOwnerEmail } from "@/lib/env";
import { clearSessionCookie, writeSessionCookie } from "@/lib/auth/session";
import { sessionRequestSchema } from "@/lib/validation/auth";
import { clientIp, consume } from "@/lib/auth/rate-limit";
import { ensureProfile } from "@/lib/data/profile";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS_PER_WINDOW = 12;

function genericFailure(status: number, reason: string) {
  return NextResponse.json({ ok: false, reason }, { status });
}

export async function POST(request: Request) {
  if (request.headers.get("content-type")?.includes("application/json") !== true) {
    return genericFailure(415, "Expected a JSON request body.");
  }

  const ip = clientIp(request);
  const throttled = consume(`session:${ip}`, MAX_ATTEMPTS_PER_WINDOW, WINDOW_MS);
  if (!throttled.allowed) {
    return NextResponse.json(
      { ok: false, reason: "Too many attempts. Try again shortly." },
      {
        status: 429,
        headers: { "Retry-After": String(throttled.retryAfterSeconds) },
      },
    );
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return genericFailure(400, "Malformed request body.");
  }

  const parsed = sessionRequestSchema.safeParse(payload);
  if (!parsed.success) {
    return genericFailure(400, "A Firebase ID token is required.");
  }

  try {
    const verified = await authAdmin().verifyIdToken(parsed.data.idToken, true);

    const email = verified.email ?? "";

    if (!isOwnerEmail(email)) {
      // Same shape and status as a bad token: this endpoint must not tell an
      // unauthenticated caller whether an address is on the allowlist.
      return genericFailure(401, "Sign-in could not be completed.");
    }

    await writeSessionCookie(verified.uid, email);

    // The dashboard must open even when this write fails, so the profile is
    // best-effort and the reason stays in the log.
    try {
      await ensureProfile(verified.uid, email);
    } catch (error) {
      console.error("[session] profile bootstrap failed", error);
    }

    return NextResponse.json({ ok: true, redirectTo: "/dashboard" });
  } catch (error) {
    if (error instanceof FirebaseConfigError) {
      return genericFailure(503, "The backend is not configured yet.");
    }
    return genericFailure(401, "Sign-in could not be completed.");
  }
}

export async function DELETE() {
  await clearSessionCookie();
  return NextResponse.json({ ok: true, redirectTo: "/" });
}
