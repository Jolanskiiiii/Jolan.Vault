import { getApps, initializeApp } from "firebase/app";
import {
  browserLocalPersistence,
  getAuth,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
  type Auth,
} from "firebase/auth";
import { getStorage, type FirebaseStorage } from "firebase/storage";
import { readPublicEnv } from "@/lib/env";

/**
 * Resolved lazily and only ever from the browser: importing the client SDK at
 * module scope in a Server Component would pull the whole Firebase bundle into
 * the server graph.
 */
export async function getFirebaseAuth(): Promise<Auth> {
  if (typeof window === "undefined") {
    throw new Error("getFirebaseAuth() may only be called from a client component.");
  }

  const env = readPublicEnv();
  const app =
    getApps().at(0) ??
    initializeApp({
      apiKey: env.NEXT_PUBLIC_FIREBASE_API_KEY,
      authDomain: env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
      projectId: env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
      storageBucket: env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
      appId: env.NEXT_PUBLIC_FIREBASE_APP_ID,
    });
  const auth = getAuth(app);

  await setPersistence(auth, browserLocalPersistence);
  return auth;
}

export async function signInWithPassword(email: string, password: string): Promise<string> {
  const auth = await getFirebaseAuth();
  const credential = await signInWithEmailAndPassword(auth, email, password);
  return credential.user.getIdToken();
}

export async function refreshIdToken(): Promise<string | null> {
  const auth = await getFirebaseAuth();
  const user = auth.currentUser;
  if (!user) return null;
  return user.getIdToken(true);
}

export async function signOutFromFirebase(): Promise<void> {
  const auth = await getFirebaseAuth();
  await signOut(auth);
}

/**
 * Storage needs the same lazily-initialised app as auth, so it is resolved
 * through `getFirebaseAuth()` rather than re-reading the environment: one app
 * instance, and the bucket name comes from `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`
 * exactly as the admin side configures it. Rules authorise writes under
 * `owners/{uid}/` for the signed-in owner only, which is why uploads can go
 * straight from the browser without passing through a server route.
 */
export async function getFirebaseStorage(): Promise<FirebaseStorage> {
  const auth = await getFirebaseAuth();
  return getStorage(auth.app);
}
