import "server-only";

import {
  AggregateField,
  FieldValue,
  type Query,
  type QueryDocumentSnapshot,
} from "firebase-admin/firestore";
import { db } from "@/lib/firebase/admin";
import type { CollectionName } from "@/types/models";

export function nowIso(): string {
  return new Date().toISOString();
}

export type OwnedRecord = { id: string; ownerId: string };

export type Page<T> = {
  rows: T[];
  nextCursor: string | null;
};

export type ListOptions = {
  orderBy?: string;
  descending?: boolean;
  limit?: number;
  cursor?: string | null;
  where?: Array<[field: string, op: "==" | "in" | ">=" | "<=" | "!=" | "array-contains", value: unknown]>;
};

const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 200;

function toRecord<T>(snapshot: QueryDocumentSnapshot): T {
  return { id: snapshot.id, ...snapshot.data() } as T;
}

/**
 * Owner scoping is applied here as well as in `firestore.rules`, so a rule
 * regression cannot silently turn the dashboard into a multi-tenant read.
 */
export function ownedQuery(name: CollectionName, ownerId: string, options: ListOptions = {}): Query {
  let query: Query = db().collection(name).where("ownerId", "==", ownerId);

  for (const [field, op, value] of options.where ?? []) {
    query = query.where(field, op, value as never);
  }

  if (options.cursor) {
    query = query.startAfter(options.cursor);
  }

  const orderBy = options.orderBy ?? "createdAt";
  query = query.orderBy(orderBy, options.descending ? "desc" : "asc");

  return query.limit(Math.min(options.limit ?? DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE));
}

export async function listOwned<T extends OwnedRecord>(
  name: CollectionName,
  ownerId: string,
  options: ListOptions = {},
): Promise<Page<T>> {
  const pageSize = Math.min(options.limit ?? DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE);
  const snapshot = await ownedQuery(name, ownerId, { ...options, limit: pageSize }).get();
  const rows = snapshot.docs.map((doc) => toRecord<T>(doc));
  const last = snapshot.docs.at(-1);

  return {
    rows,
    // A short final page is the signal that there is nothing after it, so the
    // cursor is only handed back when this page was filled.
    nextCursor:
      last && rows.length === pageSize ? String(last.get(options.orderBy ?? "createdAt")) : null,
  };
}

export async function getOwned<T extends OwnedRecord>(
  name: CollectionName,
  id: string,
  ownerId: string,
): Promise<T | null> {
  const doc = await db().collection(name).doc(id).get();
  if (!doc.exists) return null;
  const data = doc.data() as T & { ownerId?: string };
  if (data.ownerId !== ownerId) return null;
  return { ...data, id: doc.id };
}

export async function requireOwned<T extends OwnedRecord>(
  name: CollectionName,
  id: string,
  ownerId: string,
): Promise<T> {
  const record = await getOwned<T>(name, id, ownerId);
  if (!record) throw new NotFoundError(`${name}/${id}`);
  return record;
}

export class NotFoundError extends Error {
  constructor(resource: string) {
    super(`Not found: ${resource}`);
    this.name = "NotFoundError";
  }
}

export async function createOwned(
  name: CollectionName,
  ownerId: string,
  data: Record<string, unknown>,
  id?: string,
): Promise<string> {
  const timestamp = nowIso();
  const ref = id ? db().collection(name).doc(id) : db().collection(name).doc();
  const payload = {
    ...data,
    ownerId,
    createdAt: data.createdAt ?? timestamp,
    updatedAt: timestamp,
  };

  await ref.set(payload, { merge: Boolean(id) });
  return ref.id;
}

export async function updateOwned(
  name: CollectionName,
  id: string,
  ownerId: string,
  patch: Record<string, unknown>,
): Promise<void> {
  await requireOwned(name, id, ownerId);
  await db()
    .collection(name)
    .doc(id)
    .update({ ...patch, updatedAt: nowIso() });
}

export async function deleteOwned(name: CollectionName, id: string, ownerId: string): Promise<void> {
  await requireOwned(name, id, ownerId);
  await db().collection(name).doc(id).delete();
}

export function arrayRemove(value: unknown): ReturnType<typeof FieldValue.arrayRemove> {
  return FieldValue.arrayRemove(value as never);
}

export function arrayUnion(value: unknown): ReturnType<typeof FieldValue.arrayUnion> {
  return FieldValue.arrayUnion(value as never);
}

export async function countOwned(name: CollectionName, ownerId: string): Promise<number> {
  const snapshot = await db()
    .collection(name)
    .where("ownerId", "==", ownerId)
    .count()
    .get();
  return snapshot.data().count;
}

/**
 * Totals come from the server instead of a page of rows, so a number on the
 * dashboard describes the whole collection rather than the first fifty records.
 */
export async function sumOwned(
  name: CollectionName,
  ownerId: string,
  field: string,
  where: ListOptions["where"] = [],
): Promise<number> {
  let query: Query = db().collection(name).where("ownerId", "==", ownerId);
  for (const [key, op, value] of where) {
    query = query.where(key, op, value as never);
  }
  const snapshot = await query.aggregate({ total: AggregateField.sum(field) }).get();
  return Number(snapshot.data().total ?? 0);
}
