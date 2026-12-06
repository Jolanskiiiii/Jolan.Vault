import "server-only";

type Window = { count: number; startedAt: number };

/**
 * Fixed-window counters live on globalThis so a warm serverless instance keeps
 * them across invocations. This is best-effort: it does not survive a cold
 * start or a scale-out, so it slows a naive attacker rather than stopping a
 * determined one. Firestore security rules and the owner allowlist are the
 * controls that actually matter.
 */
const registry = globalThis as typeof globalThis & { __jvThrottle?: Map<string, Window> };

function windows(): Map<string, Window> {
  registry.__jvThrottle ??= new Map();
  return registry.__jvThrottle;
}

export function consume(
  key: string,
  limit: number,
  windowMs: number,
): { allowed: boolean; retryAfterSeconds: number } {
  const store = windows();
  const now = Date.now();
  const existing = store.get(key);

  if (!existing || now - existing.startedAt >= windowMs) {
    store.set(key, { count: 1, startedAt: now });
    if (store.size > 5000) {
      for (const [entryKey, entry] of store) {
        if (now - entry.startedAt >= windowMs) store.delete(entryKey);
      }
    }
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (existing.count >= limit) {
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil((windowMs - (now - existing.startedAt)) / 1000),
    };
  }

  existing.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

export function clientIp(request: Request): string {
  const headers = request.headers;
  return (
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    headers.get("real-ip") ||
    "unknown"
  );
}
