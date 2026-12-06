import "server-only";

import { db } from "@/lib/firebase/admin";
import { nowIso } from "@/lib/data/firestore";
import { COLLECTIONS, type OwnerProfile } from "@/types/models";

/**
 * The profile document is keyed by uid, so it doubles as the record of who has
 * ever signed in. It is written during the session handshake, never during a
 * render, and a failure to write it must not lock the owner out of their site.
 */
export async function ensureProfile(uid: string, email: string): Promise<void> {
  const ref = db().collection(COLLECTIONS.profiles).doc(uid);
  const snapshot = await ref.get();
  if (snapshot.exists) return;

  await ref.set({
    ownerId: uid,
    email,
    displayName: email.split("@")[0],
    photoURL: null,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  });
}

export async function getProfile(uid: string): Promise<OwnerProfile | null> {
  const snapshot = await db().collection(COLLECTIONS.profiles).doc(uid).get();
  if (!snapshot.exists) return null;
  return { id: uid, ...(snapshot.data() as Omit<OwnerProfile, "id">) };
}

export async function updateProfile(
  uid: string,
  patch: Partial<Pick<OwnerProfile, "displayName" | "photoURL">>,
): Promise<void> {
  await db()
    .collection(COLLECTIONS.profiles)
    .doc(uid)
    .set({ ...patch, ownerId: uid, updatedAt: nowIso() }, { merge: true });
}
