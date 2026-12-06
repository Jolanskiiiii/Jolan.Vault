import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { authAdmin } from "@/lib/firebase/admin";
import { readServerEnv } from "@/lib/env";
import { SESSION_COOKIE, SESSION_MAX_AGE_SECONDS } from "@/lib/auth/constants";

export type SessionPayload = {
  uid: string;
  email: string;
  issuedAt: number;
  expiresAt: number;
};

function encodePart(value: string): string {
  return Buffer.from(value, "utf8").toString("base64url");
}

function decodePart(value: string): string {
  return Buffer.from(value, "base64url").toString("utf8");
}

function sign(body: string): string {
  return createHmac("sha256", readServerEnv().SESSION_SECRET).update(body).digest("base64url");
}

function verifySignature(body: string, signature: string): boolean {
  const expected = Buffer.from(sign(body), "utf8");
  const received = Buffer.from(signature, "utf8");
  if (expected.length !== received.length) return false;
  return timingSafeEqual(expected, received);
}

export function buildSession(uid: string, email: string): { value: string; maxAge: number } {
  const now = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    uid,
    email,
    issuedAt: now,
    expiresAt: now + SESSION_MAX_AGE_SECONDS,
  };
  const body = [
    encodePart(payload.uid),
    encodePart(payload.email),
    String(payload.issuedAt),
    String(payload.expiresAt),
  ].join(".");

  return { value: `${body}.${sign(body)}`, maxAge: SESSION_MAX_AGE_SECONDS };
}

function parseSessionCookie(value: string): SessionPayload | null {
  const segments = value.split(".");
  if (segments.length !== 5) return null;

  const [uid, email, issuedAt, expiresAt, signature] = segments;
  const body = `${uid}.${email}.${issuedAt}.${expiresAt}`;
  if (!verifySignature(body, signature)) return null;

  const issued = Number(issuedAt);
  const expires = Number(expiresAt);
  if (!Number.isFinite(issued) || !Number.isFinite(expires)) return null;

  const now = Math.floor(Date.now() / 1000);
  if (expires <= now) return null;

  return { uid: decodePart(uid), email: decodePart(email), issuedAt: issued, expiresAt: expires };
}

/**
 * Signature and expiry only — no network. `resolveSession` layers the account
 * check on top of this, and the tests exercise the two separately.
 */
export function verifySessionCookie(value: string): SessionPayload | null {
  return parseSessionCookie(value);
}

export async function readSessionCookie(): Promise<string | null> {
  const store = await cookies();
  return store.get(SESSION_COOKIE)?.value ?? null;
}
export async function writeSessionCookie(uid: string, email: string): Promise<void> {
  const { value, maxAge } = buildSession(uid, email);
  const store = await cookies();
  store.set(SESSION_COOKIE, value, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge,
    secure: process.env.NODE_ENV === "production",
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

/**
 * Signature validity alone is not authorization: the user record is re-read on
 * every request so that disabling the account in the Firebase console, or
 * revoking its tokens, ends the session without waiting for the cookie to age
 * out.
 */
export async function resolveSession(): Promise<SessionPayload | null> {
  const raw = await readSessionCookie();
  if (!raw) return null;

  const payload = parseSessionCookie(raw);
  if (!payload) return null;

  try {
    const user = await authAdmin().getUser(payload.uid);
    if (user.disabled) return null;
    if (user.email?.toLowerCase() !== payload.email.toLowerCase()) return null;
    if (user.tokensValidAfterTime) {
      const validFrom = Math.floor(new Date(user.tokensValidAfterTime).getTime() / 1000);
      if (payload.issuedAt < validFrom) return null;
    }
  } catch (error) {
    // A cookie can be perfectly signed while the account lookup fails, and the
    // owner would just be bounced back to a login screen that accepts them.
    // Logging the cause is the only way to tell "expired session" from
    // "the Auth API rejected this request".
    console.error("[session] user lookup failed", error);
    return null;
  }

  return payload;
}
