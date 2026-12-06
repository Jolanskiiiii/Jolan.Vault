"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  CircleX,
  HardDriveUpload,
  Pause,
  Play,
  RotateCcw,
  Trash2,
} from "lucide-react";
import {
  deleteObject,
  ref,
  uploadBytesResumable,
  type StorageError,
  type UploadTask,
} from "firebase/storage";
import { createFileRecord } from "@/lib/actions/vault";
import { getFirebaseAuth, getFirebaseStorage } from "@/lib/firebase/client";
import { Button, IconButton } from "@/components/ui/button";
import { ProgressBar } from "@/components/ui/status";
import { useToast } from "@/components/ui/toast";
import { cn, formatBytes, percent } from "@/lib/utils";

/** Mirrors the `sizeBytes` ceiling in `fileInputSchema`, so the server never has to. */
const MAX_FILE_BYTES = 250 * 1024 * 1024;
const MAX_CONCURRENT = 3;
const INPUT_ID = "jv-vault-file-input";

/**
 * Bytes go from the browser straight to Cloud Storage; only the metadata travels
 * through a Server Action. A proxy route would hit the Vercel request-body limit
 * on exactly the files this vault exists to hold.
 */
type JobStatus = "queued" | "uploading" | "paused" | "saving" | "done" | "error" | "canceled";

type Job = {
  id: string;
  name: string;
  sizeBytes: number;
  status: JobStatus;
  progress: number;
  message?: string;
};

/** Jobs still holding quota: anything that may yet become a stored file. */
const PENDING_STATUSES: JobStatus[] = ["queued", "uploading", "paused", "saving"];

function newId(): string {
  const webCrypto = globalThis.crypto;
  if (typeof webCrypto?.randomUUID === "function") return webCrypto.randomUUID();
  // A plain-http origin on a LAN address has no `randomUUID`. The id only needs to
  // be unique inside this owner's own prefix, so raw bytes are enough.
  const bytes = new Uint8Array(16);
  if (webCrypto?.getRandomValues) webCrypto.getRandomValues(bytes);
  else for (let index = 0; index < bytes.length; index += 1) bytes[index] = Math.floor(Math.random() * 256);
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * Storage paths are `owners/{uid}/{fileId}/{name}`, and the Server Action refuses
 * anything that does not match. Dots, slashes and stray whitespace would, so the
 * name is flattened here and the original stays in the record as the display name.
 */
function sanitiseSegment(name: string, id: string): string {
  const base = (name.split(/[\\/]/).pop() ?? "").trim();
  const cleaned = base
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9._ -]+/g, "-")
    .replace(/^[. ]+/, "")
    .slice(0, 120)
    .trim();

  if (cleaned && /^[A-Za-z0-9]/.test(cleaned) && !cleaned.includes("..")) return cleaned;
  return `file-${id.slice(0, 8)}`;
}

function describeStorageError(error: unknown): string {
  const code = (error as StorageError | null)?.code ?? "";
  if (code === "storage/unauthorized" || code === "storage/forbidden") {
    return "Storage rules rejected this upload. Sign in again on this device, then retry.";
  }
  if (code === "storage/canceled") return "Upload cancelled.";
  if (code === "storage/retry-limit-exceeded") return "The upload kept failing and was stopped. Retry it.";
  return "The upload failed. Check the connection and retry.";
}

export function Uploader({
  folderId,
  quotaFreeBytes,
  quotaBytes,
}: {
  folderId: string | null;
  quotaFreeBytes: number;
  quotaBytes: number;
}) {
  const { notify } = useToast();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [dragging, setDragging] = useState(false);

  // Bytes still claimed by the queue come from the job list itself, so the quota
  // read below and the rows on screen cannot disagree.
  const active = jobs.filter((job) => PENDING_STATUSES.includes(job.status));
  const pendingBytes = active.reduce((total, job) => total + job.sizeBytes, 0);

  const files = useRef(new Map<string, File>());
  const paths = useRef(new Map<string, string>());
  const tasks = useRef(new Map<string, UploadTask>());
  const unsubs = useRef(new Map<string, () => void>());
  const queue = useRef<string[]>([]);
  const inFlight = useRef(0);
  const alive = useRef(true);

  useEffect(() => {
    const stops = unsubs.current;
    alive.current = true;
    return () => {
      alive.current = false;
      for (const stop of stops.values()) stop();
      stops.clear();
    };
  }, []);

  function patch(id: string, changes: Partial<Job>) {
    if (!alive.current) return;
    setJobs((current) => current.map((job) => (job.id === id ? { ...job, ...changes } : job)));
  }

  function release(id: string) {
    files.current.delete(id);
    paths.current.delete(id);
    tasks.current.delete(id);
    unsubs.current.delete(id);
  }

  async function discard(path: string) {
    try {
      const storage = await getFirebaseStorage();
      await deleteObject(ref(storage, path));
    } catch (error) {
      if ((error as StorageError | null)?.code !== "storage/object-not-found") {
        console.warn("[vault] orphaned upload could not be removed", path, error);
      }
    }
  }

  async function run(id: string, file: File) {
    patch(id, { status: "uploading", progress: 0, message: undefined });
    try {
      const auth = await getFirebaseAuth();
      const user = auth.currentUser;
      if (!user) {
        patch(id, {
          status: "error",
          message: "This device is not signed in to Firebase any more. Sign in again, then retry.",
        });
        return;
      }

      const storage = await getFirebaseStorage();
      const path = `owners/${user.uid}/${id}/${sanitiseSegment(file.name, id)}`;
      paths.current.set(id, path);

      const task = uploadBytesResumable(ref(storage, path), file, {
        contentType: file.type || "application/octet-stream",
      });
      tasks.current.set(id, task);

      let stop: (() => void) | null = null;
      const unsubscribe = () => {
        if (stop) {
          stop();
          unsubs.current.delete(id);
        }
      };

      await new Promise<void>((resolve, reject) => {
        // The three-callback form of task.on() is a plain teardown function; the
        // overload set also allows the subscribe helper, so the return is narrowed here.
        stop = task.on(
          "state_changed",
          (snapshot) => {
            patch(id, {
              progress: percent(snapshot.bytesTransferred, snapshot.totalBytes),
              status: snapshot.state === "paused" ? "paused" : "uploading",
            });
          },
          (error) => {
            unsubscribe();
            reject(error);
          },
          () => {
            unsubscribe();
            resolve();
          },
        ) as () => void;
        if (stop) unsubs.current.set(id, stop);
      });

      patch(id, { status: "saving", progress: 100 });

      const result = await createFileRecord({
        fileId: id,
        name: file.name,
        storagePath: path,
        contentType: file.type || "application/octet-stream",
        sizeBytes: file.size,
        folderId,
      });

      if (result.ok) {
        patch(id, { status: "done", progress: 100 });
        notify("success", `${file.name} is in the vault`, formatBytes(result.data.sizeBytes));
      } else {
        // The bytes are in the bucket but nothing points at them: remove them so a
        // rejected upload cannot silently eat the quota.
        await discard(path);
        patch(id, { status: "error", message: result.error });
        notify("error", `${file.name} could not be saved`, result.error);
      }
    } catch (error) {
      const code = (error as StorageError | null)?.code ?? "";
      if (code === "storage/canceled") patch(id, { status: "canceled", message: "Upload cancelled." });
      else patch(id, { status: "error", message: describeStorageError(error) });
    } finally {
      release(id);
    }
  }

  function pump() {
    while (inFlight.current < MAX_CONCURRENT && queue.current.length > 0) {
      const id = queue.current.shift();
      if (!id) break;
      const file = files.current.get(id);
      if (!file) {
        patch(id, { status: "canceled" });
        continue;
      }
      inFlight.current += 1;
      void run(id, file).finally(() => {
        inFlight.current -= 1;
        pump();
      });
    }
  }

  function enqueue(selected: File[]) {
    if (selected.length === 0) return;

    const added: Job[] = [];
    let free = quotaFreeBytes - pendingBytes;

    for (const file of selected) {
      const id = newId();

      if (file.size > MAX_FILE_BYTES) {
        added.push({
          id,
          name: file.name,
          sizeBytes: file.size,
          status: "error",
          progress: 0,
          message: `${formatBytes(file.size)} is over the ${formatBytes(MAX_FILE_BYTES)} per-file limit.`,
        });
        continue;
      }

      if (file.size > free) {
        added.push({
          id,
          name: file.name,
          sizeBytes: file.size,
          status: "error",
          progress: 0,
          message: `${formatBytes(file.size)} will not fit: ${formatBytes(Math.max(0, free))} of the ${formatBytes(
            quotaBytes,
          )} workspace quota is free.`,
        });
        continue;
      }

      free -= file.size;
      files.current.set(id, file);
      queue.current.push(id);
      added.push({ id, name: file.name, sizeBytes: file.size, status: "queued", progress: 0 });
    }

    setJobs((current) => [...current, ...added]);
    pump();
  }

  function retry(id: string) {
    const file = files.current.get(id);
    if (!file) {
      patch(id, {
        status: "error",
        message: "The original file is no longer attached. Pick it again from the dropzone.",
      });
      return;
    }
    queue.current.unshift(id);
    patch(id, { status: "queued", progress: 0, message: undefined });
    pump();
  }

  function pause(id: string) {
    tasks.current.get(id)?.pause();
  }

  function resume(id: string) {
    tasks.current.get(id)?.resume();
    patch(id, { status: "uploading" });
  }

  function cancel(id: string) {
    const position = queue.current.indexOf(id);
    if (position >= 0) {
      queue.current.splice(position, 1);
      release(id);
      patch(id, { status: "canceled", message: "Removed before it started." });
      return;
    }
    tasks.current.get(id)?.cancel();
  }

  function clearFinished() {
    setJobs((current) => current.filter((job) => job.status !== "done" && job.status !== "canceled"));
  }

  const remainingQuota = Math.max(0, quotaFreeBytes - pendingBytes);

  return (
    <section aria-labelledby="jv-upload-heading" className="space-y-3">
      <h2 id="jv-upload-heading" className="eyebrow">
        Add to {folderId ? "this folder" : "the vault"}
      </h2>

      <input
        id={INPUT_ID}
        type="file"
        multiple
        className="peer sr-only"
        aria-label="Choose files to upload to the vault"
        onChange={(event) => {
          enqueue(Array.from(event.target.files ?? []));
          // Clearing the input lets the owner pick the same file again after a failure.
          event.target.value = "";
        }}
      />
      <label
        htmlFor={INPUT_ID}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          enqueue(Array.from(event.dataTransfer.files ?? []));
        }}
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-md border border-dashed px-6 py-10 text-center transition-colors duration-150",
          "peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent",
          dragging ? "border-accent bg-surface-elevated" : "border-border bg-surface hover:bg-surface-elevated",
        )}
      >
        <HardDriveUpload className={cn("size-5", dragging ? "text-accent" : "text-foreground-subtle")} aria-hidden />
        <span className="text-sm text-foreground">Drop files here, or choose from this device</span>
        <span className="text-xs text-foreground-muted">
          Up to {formatBytes(MAX_FILE_BYTES)} per file · {formatBytes(remainingQuota)} of your quota left ·
          uploads go straight to Cloud Storage
        </span>
      </label>

      {jobs.length > 0 ? (
        <div className="rounded-md border border-border bg-surface">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-2.5">
            <p role="status" className="text-xs text-foreground-muted">
              {active.length > 0
                ? `${active.length} upload${active.length === 1 ? "" : "s"} in progress`
                : `${jobs.length} file${jobs.length === 1 ? "" : "s"} handled`}
            </p>
            <Button variant="ghost" size="sm" onClick={clearFinished}>
              Clear finished
            </Button>
          </div>

          <ul>
            {jobs.map((job) => (
              <JobRow
                key={job.id}
                job={job}
                onPause={() => pause(job.id)}
                onResume={() => resume(job.id)}
                onRetry={() => retry(job.id)}
                onCancel={() => cancel(job.id)}
              />
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

const STATUS_LABEL: Record<JobStatus, string> = {
  queued: "Waiting",
  uploading: "Uploading",
  paused: "Paused",
  saving: "Saving record",
  done: "Saved",
  error: "Failed",
  canceled: "Cancelled",
};

function JobRow({
  job,
  onPause,
  onResume,
  onRetry,
  onCancel,
}: {
  job: Job;
  onPause: () => void;
  onResume: () => void;
  onRetry: () => void;
  onCancel: () => void;
}) {
  const done = job.status === "done";
  const failed = job.status === "error";

  return (
    <li className="border-t border-border px-4 py-3 first:border-t-0">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm text-foreground">{job.name}</p>
          <p className="mt-0.5 text-xs text-foreground-muted">
            {formatBytes(job.sizeBytes)} · {STATUS_LABEL[job.status]}
            {job.status === "uploading" ? ` · ${job.progress}%` : ""}
          </p>
        </div>

        {done ? <Check className="size-4 shrink-0 text-success" aria-hidden /> : null}
        {failed ? <CircleX className="size-4 shrink-0 text-danger" aria-hidden /> : null}

        <div className="flex shrink-0 items-center gap-1">
          {job.status === "uploading" ? (
            <IconButton label={`Pause ${job.name}`} onClick={onPause}>
              <Pause className="size-4" />
            </IconButton>
          ) : null}
          {job.status === "paused" ? (
            <IconButton label={`Resume ${job.name}`} onClick={onResume}>
              <Play className="size-4" />
            </IconButton>
          ) : null}
          {failed ? (
            <IconButton label={`Retry ${job.name}`} onClick={onRetry}>
              <RotateCcw className="size-4" />
            </IconButton>
          ) : null}
          {!done && job.status !== "canceled" ? (
            <IconButton label={`Cancel ${job.name}`} onClick={onCancel}>
              <Trash2 className="size-4" />
            </IconButton>
          ) : null}
        </div>
      </div>

      {job.status === "uploading" || job.status === "paused" ? (
        <ProgressBar className="mt-2" value={job.progress} tone={job.status === "paused" ? "neutral" : "accent"} />
      ) : null}

      {job.message ? (
        <p className={cn("mt-2 text-xs leading-relaxed", failed ? "text-danger" : "text-foreground-muted")}>
          {job.message}
        </p>
      ) : null}
    </li>
  );
}
