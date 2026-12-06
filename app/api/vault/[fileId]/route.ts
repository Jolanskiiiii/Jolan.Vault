import { Readable } from "node:stream";
import { UnauthorizedError, requireOwnerApi } from "@/lib/auth/dal";
import { getOwned, nowIso } from "@/lib/data/firestore";
import { db, storageBucket } from "@/lib/firebase/admin";
import { COLLECTIONS, type FileRecord } from "@/types/models";

/**
 * Streams an owner's own file out of Cloud Storage.
 *
 * The document id is the only thing the client supplies: `getOwned` resolves it
 * against the session uid, so a guessed id belonging to another workspace reads
 * as a 404 and never confirms that a storage path exists. The `storagePath`
 * itself never leaves the server.
 */
const RISKY_INLINE_TYPES = new Set([
  "text/html",
  "application/xhtml+xml",
  "image/svg+xml",
  "text/xml",
  "application/xml",
  "application/mathml+xml",
]);

function problem(status: number, message: string): Response {
  return new Response(JSON.stringify({ ok: false, error: message }), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "private, no-store",
    },
  });
}

/** Quotes and control characters would break out of the Content-Disposition value. */
function disposition(type: "inline" | "attachment", name: string): string {
  const safe = name.replace(/[\u0000-\u001f\u007f"\\]/g, " ").trim() || "download";
  return `${type}; filename="${safe}"; filename*=UTF-8''${encodeURIComponent(safe)}`;
}

export async function GET(request: Request, context: { params: Promise<{ fileId: string }> }) {
  const { fileId } = await context.params;
  const inline = new URL(request.url).searchParams.get("inline") === "1";

  try {
    const owner = await requireOwnerApi();
    const file = await getOwned<FileRecord>(COLLECTIONS.files, fileId, owner.uid);
    if (!file) return problem(404, "No such file in this workspace.");

    const object = storageBucket().file(file.storagePath);
    let stored: { size?: string | number; contentType?: string };
    try {
      const [metadata] = await object.getMetadata();
      stored = metadata;
    } catch (error) {
      if ((error as { code?: number } | null)?.code === 404) {
        return problem(410, "The stored object is no longer in the bucket.");
      }
      throw error;
    }

    // Written straight to the document rather than through `updateOwned`, because
    // merely opening a file must not move it to the top of "recently updated".
    // Best effort: a failed touch must not block the download.
    db()
      .collection(COLLECTIONS.files)
      .doc(file.id)
      .update({ lastAccessedAt: nowIso() })
      .catch((error: unknown) => console.error("[vault] lastAccessedAt not recorded", error));

    // The bucket's own size is authoritative, so Content-Length cannot truncate or
    // hang the response when a record has drifted from the object.
    const sizeBytes = Number(stored.size ?? file.sizeBytes);
    const reportedType = stored.contentType || file.contentType || "application/octet-stream";
    // Anything that could run as a document on our origin is served as plain text
    // when the browser is asked to render it; a download keeps the real type.
    const contentType =
      inline && RISKY_INLINE_TYPES.has(reportedType.toLowerCase())
        ? "text/plain; charset=utf-8"
        : reportedType;

    const stream = object.createReadStream();
    stream.on("error", (error: unknown) => console.error("[vault] stream aborted", error));
    const body = Readable.toWeb(stream) as ReadableStream;

    const headers = new Headers({
      "content-type": contentType.includes("/") ? contentType : "application/octet-stream",
      "content-disposition": disposition(inline ? "inline" : "attachment", file.name),
      "x-content-type-options": "nosniff",
      "cache-control": "private, no-store",
      "referrer-policy": "no-referrer",
    });
    if (Number.isFinite(sizeBytes) && sizeBytes > 0) headers.set("content-length", String(sizeBytes));

    return new Response(body, { status: 200, headers });
  } catch (error) {
    if (error instanceof UnauthorizedError) return problem(401, "Sign in again on this device.");
    console.error("[vault] stream failed", error);
    return problem(500, "The file could not be read from storage.");
  }
}
