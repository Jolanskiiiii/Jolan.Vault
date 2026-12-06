"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { Route } from "next";
import {
  Archive,
  Clock,
  FolderOpen,
  FolderPlus,
  House,
  ChevronRight,
  Info,
  Search,
  Star,
  X,
} from "lucide-react";
import {
  deleteFile,
  deleteFolder,
  moveFolder,
  setArchived,
  toggleFavorite,
  updateFileMeta,
} from "@/lib/actions/vault";
import type { ActionResult } from "@/lib/actions/kit";
import type { VaultFileItem, VaultSnapshot, VaultSort, VaultView } from "@/lib/data/vault";
import type { Folder } from "@/types/models";
import { FileMetaDialog } from "@/components/vault/file-meta-dialog";
import { FileRow } from "@/components/vault/file-row";
import { FolderCard } from "@/components/vault/folder-card";
import { FolderDialog } from "@/components/vault/folder-dialog";
import { MoveDialog } from "@/components/vault/move-dialog";
import { StorageMeter } from "@/components/vault/storage-meter";
import { Uploader } from "@/components/vault/uploader";
import { Button, buttonClasses } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/form";
import { EmptyState } from "@/components/ui/status";
import { PageHeader } from "@/components/ui/surface";
import { useToast } from "@/components/ui/toast";
import { cn, formatBytes } from "@/lib/utils";

type Dialog =
  | { kind: "none" }
  | { kind: "new-folder" }
  | { kind: "rename-folder"; folder: Folder }
  | { kind: "file-meta"; file: VaultFileItem }
  | { kind: "move-file"; file: VaultFileItem }
  | { kind: "move-folder"; folder: Folder }
  | { kind: "delete-file"; file: VaultFileItem }
  | { kind: "delete-folder"; folder: Folder };

const VIEW_TABS: Array<{ view: VaultView; label: string; icon: typeof Star }> = [
  { view: "all", label: "All", icon: FolderOpen },
  { view: "favorites", label: "Favourites", icon: Star },
  { view: "recent", label: "Recent", icon: Clock },
  { view: "archived", label: "Archive", icon: Archive },
];

const SORTS: Array<{ value: VaultSort; label: string }> = [
  { value: "name", label: "Name A–Z" },
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "updated", label: "Recently updated" },
  { value: "largest", label: "Largest" },
  { value: "smallest", label: "Smallest" },
];

/** Descendant ids of a folder, used to forbid moving a folder into itself. */
function descendantIds(folderId: string, folders: Folder[]): string[] {
  const out = [folderId];
  const seen = new Set(out);
  for (let index = 0; index < out.length; index += 1) {
    for (const folder of folders) {
      if (folder.parentId === out[index] && !seen.has(folder.id)) {
        seen.add(folder.id);
        out.push(folder.id);
      }
    }
  }
  return out;
}

function withQuery(path: string, values: { view: VaultView; sort: VaultSort; q: string }): string {
  const params = new URLSearchParams();
  if (values.view !== "all") params.set("view", values.view);
  if (values.sort !== "name") params.set("sort", values.sort);
  if (values.q) params.set("q", values.q);
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

export function VaultBrowser({
  snapshot,
  folderId,
  rootHref,
  previewFileId = null,
}: {
  snapshot: VaultSnapshot;
  folderId: string | null;
  rootHref: string;
  /** Opens one file's preview on first paint: `?file=` deep links from Notes and Tasks. */
  previewFileId?: string | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { notify } = useToast();

  const [dialog, setDialog] = useState<Dialog>({ kind: "none" });
  const [pending, setPending] = useState<string | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(previewFileId);
  const [search, setSearch] = useState(snapshot.query);
  const [syncedQuery, setSyncedQuery] = useState(snapshot.query);
  const [syncedFile, setSyncedFile] = useState<string | null | undefined>(undefined);

  const searching = snapshot.query.length > 0;
  const scopedToFolder = snapshot.view === "all" && !searching;
  const showLocation = !scopedToFolder;

  // The URL is the source of truth: tab links and the clear button rewrite it server-side.
  if (syncedQuery !== snapshot.query) {
    setSyncedQuery(snapshot.query);
    setSearch(snapshot.query);
  }

  // A new ?file= deep link always wins over whatever was open before.
  if (previewFileId && previewFileId !== syncedFile) {
    setSyncedFile(previewFileId);
    setPreviewId(previewFileId);
  }

  const closeDialog = () => setDialog({ kind: "none" });

  function navigate(values: Partial<{ view: VaultView; sort: VaultSort; q: string }>) {
    const next = withQuery(pathname || rootHref, {
      view: values.view ?? snapshot.view,
      sort: values.sort ?? snapshot.sort,
      q: values.q ?? snapshot.query,
    });
    router.replace(next as Route, { scroll: false });
  }

  // Every vault action resolves to an object, which also keeps ActionResult<T>
  // narrowing `data` to T instead of T | undefined.
  async function mutate<T extends object>(
    pendingKey: string,
    title: string,
    action: () => Promise<ActionResult<T>>,
    onDone: (data: T) => void,
  ) {
    setPending(pendingKey);
    try {
      const result = await action();
      if (!result.ok) {
        notify("error", title, result.error);
        return;
      }
      // ActionResult only exposes `data` on the success branch, which the check
      // above has already selected; the conditional type is not narrowed for us.
      onDone(result.data as T);
    } catch (error) {
      console.error("[vault] action failed", error);
      notify("error", title, "The workspace could not be reached. Try again.");
    } finally {
      setPending(null);
    }
  }

  const subtitle = useMemo(() => {
    const parts = [
      `${snapshot.folders.length} folder${snapshot.folders.length === 1 ? "" : "s"}`,
      `${snapshot.files.length} file${snapshot.files.length === 1 ? "" : "s"}`,
      formatBytes(
        snapshot.files.reduce((total, file) => (file.archived ? total : total + file.sizeBytes), 0),
      ),
    ];
    return `${parts.join(" · ")} · ${formatBytes(snapshot.storage.usedBytes)} of ${formatBytes(
      snapshot.storage.quotaBytes,
    )} used`;
  }, [snapshot]);

  const title = searching
    ? `Results for “${snapshot.query}”`
    : snapshot.view === "favorites"
      ? "Favourites"
      : snapshot.view === "archived"
        ? "Archive"
        : snapshot.view === "recent"
          ? "Recently updated"
          : (snapshot.current?.name ?? "My Vault");

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title={title}
        description={subtitle}
        actions={
          <Button
            variant="secondary"
            onClick={() => setDialog({ kind: "new-folder" })}
            disabled={snapshot.view !== "all" || searching}
          >
            <FolderPlus className="size-4" />
            New folder
          </Button>
        }
      />

      {scopedToFolder && snapshot.trail.length > 0 ? (
        <nav aria-label="Folder path" className="mt-4">
          <ol className="flex flex-wrap items-center gap-1 text-sm">
            <li>
              <Link
                href={"/dashboard/vault" as Route}
                className="inline-flex items-center gap-1.5 rounded-sm px-1 py-0.5 text-foreground-muted hover:text-foreground"
              >
                <House className="size-3.5" />
                Vault
              </Link>
            </li>
            {snapshot.trail.map((folder, index) => {
              const last = index === snapshot.trail.length - 1;
              return (
                <li key={folder.id} className="flex items-center gap-1">
                  <ChevronRight className="size-3.5 text-foreground-subtle" aria-hidden />
                  {last ? (
                    <span aria-current="page" className="px-1 py-0.5 text-foreground">
                      {folder.name}
                    </span>
                  ) : (
                    <Link
                      href={`/dashboard/vault/${folder.id}` as Route}
                      className="rounded-sm px-1 py-0.5 text-foreground-muted hover:text-foreground"
                    >
                      {folder.name}
                    </Link>
                  )}
                </li>
              );
            })}
          </ol>
        </nav>
      ) : null}

      <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div
          role="tablist"
          aria-label="Vault view"
          className="flex flex-wrap items-center gap-1 rounded-sm border border-border p-1"
        >
          {VIEW_TABS.map((tab) => {
            const active = snapshot.view === tab.view;
            const Icon = tab.icon;
            return (
              <Link
                key={tab.view}
                href={withQuery("/dashboard/vault", { view: tab.view, sort: snapshot.sort, q: "" }) as Route}
                role="tab"
                aria-selected={active}
                className={cn(
                  "inline-flex items-center gap-2 rounded-sm px-3 py-1.5 text-sm transition-colors duration-150",
                  active
                    ? "bg-surface-elevated text-foreground"
                    : "text-foreground-muted hover:bg-surface-hover hover:text-foreground",
                )}
              >
                <Icon className="size-3.5" />
                {tab.label}
              </Link>
            );
          })}
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              navigate({ q: search.trim() });
            }}
            className="flex items-end gap-2"
            role="search"
          >
            <div className="w-56">
              <label htmlFor="jv-vault-search" className="text-xs font-medium tracking-wide text-foreground-muted">
                Search the vault
              </label>
              <div className="mt-1.5 flex h-10 items-center gap-2 rounded-sm border border-border bg-surface px-3 transition-colors duration-150 focus-within:border-border-strong focus-within:outline-2 focus-within:outline-offset-1">
                <Search className="size-3.5 shrink-0 text-foreground-subtle" aria-hidden />
                <input
                  id="jv-vault-search"
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Name, description or tag"
                  className="w-full min-w-0 bg-transparent text-sm text-foreground placeholder:text-foreground-subtle focus:outline-none"
                />
                {search ? (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => {
                      setSearch("");
                      navigate({ q: "" });
                    }}
                    className="shrink-0 rounded-sm p-1 text-foreground-subtle hover:text-foreground"
                  >
                    <X className="size-3.5" />
                  </button>
                ) : null}
              </div>
            </div>
            <Button type="submit" variant="secondary">
              Search
            </Button>
          </form>

          <div className="w-44">
            <Select
              label="Sort files"
              value={snapshot.sort}
              onChange={(event) => navigate({ sort: event.target.value as VaultSort })}
              options={SORTS}
            />
          </div>
        </div>
      </div>

      {snapshot.view !== "all" ? (
        <p className="mt-3 flex items-start gap-2 text-xs text-foreground-subtle">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {snapshot.view === "archived"
            ? "Archived files leave their folder listings and stop counting against the active quota, but the bytes stay in the bucket."
            : "This view spans the whole vault, not just the folder you were in."}
        </p>
      ) : null}

      {searching ? (
        <p className="mt-3 flex items-start gap-2 text-xs text-foreground-subtle">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          Matches names, descriptions and tags across every folder.
          {snapshot.truncated
            ? ` Only the first ${snapshot.totalFiles} file records were scanned, so deep results may be incomplete.`
            : ""}
        </p>
      ) : null}

      {snapshot.view === "all" && !searching ? (
        <div className="mt-6">
          <Uploader
            folderId={folderId}
            quotaFreeBytes={snapshot.storage.freeBytes}
            quotaBytes={snapshot.storage.quotaBytes}
          />
        </div>
      ) : null}

      <StorageMeter usage={snapshot.storage} />

      {scopedToFolder || searching ? (
        <section aria-labelledby="jv-folders-heading" className="mt-10">
          <h2 id="jv-folders-heading" className="eyebrow">
            {searching ? "Matching folders" : "Folders"}
          </h2>
          {snapshot.folders.length === 0 ? (
            <p className="mt-3 text-sm text-foreground-muted">
              {searching ? "No folder name or description matches that." : "No folders here yet."}
            </p>
          ) : (
            <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {snapshot.folders.map((folder) => (
                <li key={folder.id}>
                  <FolderCard
                    folder={folder}
                    stats={snapshot.stats[folder.id] ?? { files: 0, bytes: 0 }}
                    subtree={snapshot.subtree[folder.id] ?? { folders: 0, files: 0, bytes: 0 }}
                    onRename={() => setDialog({ kind: "rename-folder", folder })}
                    onMove={() => setDialog({ kind: "move-folder", folder })}
                    onDelete={() => setDialog({ kind: "delete-folder", folder })}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      <section aria-labelledby="jv-files-heading" className="mt-10">
        <h2 id="jv-files-heading" className="eyebrow">
          {searching ? "Matching files" : snapshot.view === "favorites" ? "Pinned files" : "Files"}
        </h2>

        {snapshot.files.length === 0 ? (
          <EmptyState
            className="mt-3"
            icon={snapshot.view === "favorites" ? Star : snapshot.view === "archived" ? Archive : FolderOpen}
            title={
              searching
                ? `Nothing matches “${snapshot.query}”`
                : snapshot.view === "favorites"
                  ? "Nothing pinned yet"
                  : snapshot.view === "archived"
                    ? "The archive is empty"
                    : snapshot.view === "recent"
                      ? "No recent activity"
                      : scopedToFolder
                        ? "This folder is empty"
                        : "No files yet"
            }
            description={
              searching
                ? "Search looks at file names, descriptions and tags. Folders are matched by name and description."
                : snapshot.view === "favorites"
                  ? "Pin a file from its row actions and it will collect here."
                  : snapshot.view === "archived"
                    ? "Archived files keep their storage object but leave the folder listings."
                    : snapshot.view === "recent"
                      ? "Nothing has been uploaded, renamed, tagged or moved yet."
                      : scopedToFolder
                        ? "Drop files above, or create a folder to group them."
                        : "Upload something from the vault root."
            }
            action={
              searching ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setSearch("");
                    navigate({ q: "" });
                  }}
                >
                  Clear search
                </Button>
              ) : snapshot.view === "archived" || snapshot.view === "favorites" || snapshot.view === "recent" ? (
                <Link href={"/dashboard/vault" as Route} className={buttonClasses("secondary", "sm")}>
                  Back to the vault
                </Link>
              ) : (
                <Button variant="secondary" size="sm" onClick={() => setDialog({ kind: "new-folder" })}>
                  <FolderPlus className="size-3.5" />
                  New folder
                </Button>
              )
            }
          />
        ) : (
          <ul className="mt-3 divide-y divide-border rounded-md border border-border bg-surface">
            {snapshot.files.map((file) => (
              <FileRow
                key={file.id}
                file={file}
                showLocation={showLocation}
                previewOpen={previewId === file.id}
                busy={pending === file.id}
                onTogglePreview={() => setPreviewId((current) => (current === file.id ? null : file.id))}
                onRename={() => setDialog({ kind: "file-meta", file })}
                onMove={() => setDialog({ kind: "move-file", file })}
                onToggleFavorite={() =>
                  mutate(file.id, `${file.name} could not be updated`, () => toggleFavorite({ fileId: file.id }), () =>
                    notify("success", file.favorite ? "Removed from favourites" : "Pinned to favourites", file.name),
                  )
                }
                onToggleArchive={() =>
                  mutate(
                    file.id,
                    `${file.name} could not be archived`,
                    () => setArchived({ fileId: file.id, archived: !file.archived }),
                    (data) =>
                      notify(
                        "success",
                        data.archived ? "Moved to the archive" : "Restored to the vault",
                        data.name,
                      ),
                  )
                }
                onDelete={() => setDialog({ kind: "delete-file", file })}
              />
            ))}
          </ul>
        )}
      </section>

      <FolderDialog
        open={dialog.kind === "new-folder"}
        mode="create"
        parentId={folderId}
        parentName={snapshot.current?.name ?? null}
        onClose={closeDialog}
      />
      <FolderDialog
        open={dialog.kind === "rename-folder"}
        mode="rename"
        folder={dialog.kind === "rename-folder" ? dialog.folder : null}
        parentId={dialog.kind === "rename-folder" ? dialog.folder.parentId : null}
        parentName={null}
        onClose={closeDialog}
      />
      <FileMetaDialog
        open={dialog.kind === "file-meta"}
        file={dialog.kind === "file-meta" ? dialog.file : null}
        onClose={closeDialog}
      />

      <MoveDialog
        open={dialog.kind === "move-file" || dialog.kind === "move-folder"}
        onClose={closeDialog}
        title={dialog.kind === "move-folder" ? "Move folder" : "Move file"}
        description={
          dialog.kind === "move-file"
            ? `${dialog.file.name} · ${formatBytes(dialog.file.sizeBytes)}`
            : dialog.kind === "move-folder"
              ? `Everything inside ${dialog.folder.name} moves with it.`
              : undefined
        }
        folders={snapshot.allFolders}
        excludeIds={dialog.kind === "move-folder" ? descendantIds(dialog.folder.id, snapshot.allFolders) : []}
        currentValue={
          dialog.kind === "move-file"
            ? dialog.file.folderId
            : dialog.kind === "move-folder"
              ? dialog.folder.parentId
              : null
        }
        isPending={pending === "move"}
        onMove={(target) => {
          if (dialog.kind === "move-file") {
            const file = dialog.file;
            void mutate(
              "move",
              `${file.name} could not be moved`,
              () =>
                updateFileMeta({
                  fileId: file.id,
                  name: file.name,
                  description: file.description,
                  tags: file.tags,
                  folderId: target,
                }),
              () => notify("success", "File moved", file.name),
            );
            return;
          }
          if (dialog.kind === "move-folder") {
            const folder = dialog.folder;
            void mutate(
              "move",
              `${folder.name} could not be moved`,
              () => moveFolder({ folderId: folder.id, targetParentId: target }),
              () => notify("success", "Folder moved", folder.name),
            );
          }
          closeDialog();
        }}
      />

      <ConfirmDialog
        open={dialog.kind === "delete-file"}
        title="Delete this file?"
        confirmLabel="Delete file"
        isPending={pending === "delete-file"}
        onCancel={closeDialog}
        body={
          dialog.kind === "delete-file" ? (
            <p>
              Deletes <span className="text-foreground">{dialog.file.name}</span> (
              {formatBytes(dialog.file.sizeBytes)}) from Cloud Storage and removes it from the vault. The object
              is gone immediately and this cannot be undone.
            </p>
          ) : null
        }
        onConfirm={() => {
          if (dialog.kind !== "delete-file") return;
          const file = dialog.file;
          void mutate(
            "delete-file",
            `${file.name} was not deleted`,
            () => deleteFile({ fileId: file.id }),
            (data) => {
              if (previewId === file.id) setPreviewId(null);
              notify("success", "File deleted", `${data.name} · ${formatBytes(data.sizeBytes)} freed`);
            },
          );
          closeDialog();
        }}
      />

      <ConfirmDialog
        open={dialog.kind === "delete-folder"}
        title="Delete this folder?"
        confirmLabel="Delete folder and contents"
        isPending={pending === "delete-folder"}
        onCancel={closeDialog}
        body={
          dialog.kind === "delete-folder" ? (
            (() => {
              const folder = dialog.folder;
              const nested = snapshot.subtree[folder.id] ?? { folders: 0, files: 0, bytes: 0 };
              const direct = snapshot.stats[folder.id] ?? { files: 0, bytes: 0 };
              const held =
                nested.files + direct.files === 0
                  ? nested.folders === 0
                    ? "It is empty."
                    : `It holds ${nested.folders} subfolder${nested.folders === 1 ? "" : "s"} (no files directly inside).`
                  : `Deletes ${nested.files + direct.files} file${
                      nested.files + direct.files === 1 ? "" : "s"
                    } (${formatBytes(nested.bytes + direct.bytes)}) from Cloud Storage, plus ${
                      nested.folders
                    } subfolder${nested.folders === 1 ? "" : "s"}.`;
              return (
                <p>
                  Deletes the folder <span className="text-foreground">{folder.name}</span> and everything below
                  it. {held} This cannot be undone.
                </p>
              );
            })()
          ) : null
        }
        onConfirm={() => {
          if (dialog.kind !== "delete-folder") return;
          const folder = dialog.folder;
          void mutate(
            "delete-folder",
            `${folder.name} was not deleted`,
            () => deleteFolder({ folderId: folder.id, cascade: true }),
            (data) => {
              notify(
                "success",
                "Folder deleted",
                `${data.folders} folder${data.folders === 1 ? "" : "s"} and ${data.files} file${
                  data.files === 1 ? "" : "s"
                } removed · ${formatBytes(data.bytes)} freed`,
              );
              if (folderId === folder.id) router.replace("/dashboard/vault" as Route);
            },
          );
          closeDialog();
        }}
      />
    </div>
  );
}
