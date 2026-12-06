import "server-only";

import fs from "node:fs";
import path from "node:path";
import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { getStorage, type Storage } from "firebase-admin/storage";
import { readPublicEnv, readServerEnv } from "@/lib/env";

/**
 * firebase-admin 14 exports the `Storage` class but not the `Bucket` type it
 * hands back, so the bucket type is derived rather than imported.
 */
export type Bucket = ReturnType<Storage["bucket"]>;

export class FirebaseConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FirebaseConfigError";
  }
}

type AdminBundle = {
  app: App;
  db: Firestore;
  auth: Auth;
  storage: Storage;
  bucket: Bucket;
  bucketName: string;
};

/**
 * Vercel reuses a warm Node process across invocations but re-evaluates module
 * scope on a new bundle, so a plain module-level `let` can leave two Admin apps
 * alive with different credentials after a deploy. globalThis keeps exactly one.
 */
const cache = globalThis as typeof globalThis & { __jvAdmin?: AdminBundle };

function readServiceAccount(): { clientEmail: string; privateKey: string; projectId: string } {
  const env = readServerEnv();

  const raw = (() => {
    if (env.FIREBASE_SERVICE_ACCOUNT_JSON) return env.FIREBASE_SERVICE_ACCOUNT_JSON;
    if (env.FIREBASE_SERVICE_ACCOUNT_FILE) {
      // Without the ignore hint, static analysis treats this as "read anything
      // under the project root" and traces every source file into the deploy
      // bundle. On Vercel prefer FIREBASE_SERVICE_ACCOUNT_JSON as an
      // environment variable; the file path exists for local development.
      const resolved = path.resolve(/* turbopackIgnore: true */ process.cwd(), env.FIREBASE_SERVICE_ACCOUNT_FILE);
      if (!fs.existsSync(resolved)) {
        throw new FirebaseConfigError(
          `FIREBASE_SERVICE_ACCOUNT_FILE points at ${resolved}, which does not exist.`,
        );
      }
      return fs.readFileSync(/* turbopackIgnore: true */ resolved, "utf8");
    }
    throw new FirebaseConfigError(
      "No admin credentials. Set FIREBASE_SERVICE_ACCOUNT_FILE or FIREBASE_SERVICE_ACCOUNT_JSON.",
    );
  })();

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new FirebaseConfigError("The Firebase service account value is not valid JSON.");
  }

  const account = parsed as Partial<{
    client_email: string;
    private_key: string;
    project_id: string;
  }>;

  if (!account.client_email || !account.private_key || !account.project_id) {
    throw new FirebaseConfigError(
      "Service account JSON must contain client_email, private_key and project_id.",
    );
  }

  return {
    clientEmail: account.client_email,
    privateKey: account.private_key.replace(/\\n/g, "\n"),
    projectId: account.project_id,
  };
}

export function getAdmin(): AdminBundle {
  if (cache.__jvAdmin) return cache.__jvAdmin;

  const web = readPublicEnv();
  const account = readServiceAccount();

  if (account.projectId !== web.NEXT_PUBLIC_FIREBASE_PROJECT_ID) {
    throw new FirebaseConfigError(
      `Project mismatch: the browser config points at ${web.NEXT_PUBLIC_FIREBASE_PROJECT_ID} but the service account belongs to ${account.projectId}.`,
    );
  }

  const bucketName = web.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET.replace(/^gs:\/\//, "");

  const app =
    getApps().at(0) ??
    initializeApp({
      credential: cert({
        projectId: account.projectId,
        clientEmail: account.clientEmail,
        privateKey: account.privateKey,
      }),
      storageBucket: bucketName,
    });

  const storage = getStorage(app);

  cache.__jvAdmin = {
    app,
    db: getFirestore(app),
    auth: getAuth(app),
    storage,
    bucket: storage.bucket(bucketName),
    bucketName,
  };

  return cache.__jvAdmin;
}

export function db(): Firestore {
  return getAdmin().db;
}

export function authAdmin(): Auth {
  return getAdmin().auth;
}

export function storageBucket(): Bucket {
  return getAdmin().bucket;
}
