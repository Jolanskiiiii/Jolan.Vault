"use client";

import {
  Archive,
  ArchiveRestore,
  Download,
  Eye,
  FileArchive,
  FileCode2,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileType2,
  FileVideo,
  FolderInput,
  Music,
  Pencil,
  Star,
  Trash2,
} from "lucide-react";
import type { VaultFileItem } from "@/lib/data/vault";
import { ActionMenu } from "@/components/vault/action-menu";
import { FilePreview } from "@/components/vault/file-preview";
import { IconButton } from "@/components/ui/button";
import { Badge } from "@/components/ui/status";
import { cn, formatBytes, relativeTime } from "@/lib/utils";

/**
 * The glyph is chosen here rather than returned as a component from render: a
 * component resolved inside `FileRow` would remount its state on every row
 * render.
 */
function TypeIcon({ file, className }: { file: VaultFileItem; className?: string }) {
  const type = file.contentType.toLowerCase();
  if (type.startsWith("image/") && type !== "image/svg+xml")
    return <FileImage className={className} aria-hidden />;
  if (type === "application/pdf") return <FileType2 className={className} aria-hidden />;
  if (type.startsWith("video/")) return <FileVideo className={className} aria-hidden />;
  if (type.startsWith("audio/")) return <Music className={className} aria-hidden />;
  if (/sheet|csv|spreadsheet/.test(type)) return <FileSpreadsheet className={className} aria-hidden />;
  if (/archive|zip|compressed|tar/.test(type)) return <FileArchive className={className} aria-hidden />;
  if (/json|javascript|typescript|xml|yaml|x-sh/.test(type))
    return <FileCode2 className={className} aria-hidden />;
  return <FileText className={className} aria-hidden />;
}

export type FileRowProps = {
  file: VaultFileItem;
  /** Location only matters when the list spans more than one folder. */
  showLocation: boolean;
  previewOpen: boolean;
  busy: boolean;
  onTogglePreview: () => void;
  onRename: () => void;
  onMove: () => void;
  onToggleFavorite: () => void;
  onToggleArchive: () => void;
  onDelete: () => void;
};

export function FileRow({
  file,
  showLocation,
  previewOpen,
  busy,
  onTogglePreview,
  onRename,
  onMove,
  onToggleFavorite,
  onToggleArchive,
  onDelete,
}: FileRowProps) {
  const extension = file.name.includes(".") ? file.name.split(".").pop() : null;

  const summary = [
    formatBytes(file.sizeBytes),
    extension ? extension.toUpperCase().slice(0, 6) : file.contentType.split("/").pop(),
    showLocation ? (file.folderName ?? "Vault root") : null,
    relativeTime(file.updatedAt),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <li className="border-t border-border first:border-t-0">
      <div className="flex items-center gap-3 px-4 py-3 transition-colors duration-150 hover:bg-surface-hover">
        <TypeIcon file={file} className="size-4 shrink-0 text-foreground-subtle" />

        <button
          type="button"
          onClick={onTogglePreview}
          aria-expanded={previewOpen}
          className="min-w-0 flex-1 text-left"
        >
          <span className="flex items-center gap-2">
            <span className="truncate text-sm text-foreground">{file.name}</span>
            {file.favorite ? <Badge tone="accent">Pinned</Badge> : null}
            {file.archived ? <Badge tone="warning">Archived</Badge> : null}
          </span>
          <span className="mt-0.5 block truncate text-xs text-foreground-muted">{summary}</span>
        </button>

        <div className={cn("flex shrink-0 items-center gap-1", busy && "pointer-events-none opacity-50")}>
          <IconButton
            label={file.favorite ? `Unpin ${file.name} from favourites` : `Pin ${file.name} to favourites`}
            onClick={onToggleFavorite}
          >
            <Star className={cn("size-4", file.favorite && "fill-current text-accent")} />
          </IconButton>

          <a
            href={`/api/vault/${file.id}`}
            download={file.name}
            aria-label={`Download ${file.name}`}
            title={`Download ${file.name}`}
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-sm border border-transparent text-foreground-muted transition-colors duration-150 hover:bg-surface-hover hover:text-foreground"
          >
            <Download className="size-4" />
          </a>

          <IconButton
            label={previewOpen ? `Hide preview of ${file.name}` : `Preview ${file.name}`}
            onClick={onTogglePreview}
            aria-expanded={previewOpen}
          >
            <Eye className={cn("size-4", previewOpen && "text-accent")} />
          </IconButton>

          <ActionMenu
            label={`Actions for ${file.name}`}
            items={[
              { label: "Rename and describe", icon: Pencil, onSelect: onRename },
              { label: "Move to folder", icon: FolderInput, onSelect: onMove },
              {
                label: file.favorite ? "Unpin from favourites" : "Pin to favourites",
                icon: Star,
                onSelect: onToggleFavorite,
              },
              {
                label: file.archived ? "Restore from archive" : "Archive",
                icon: file.archived ? ArchiveRestore : Archive,
                onSelect: onToggleArchive,
              },
              {
                label: "Delete from vault",
                icon: Trash2,
                onSelect: onDelete,
                tone: "danger",
              },
            ]}
          />
        </div>
      </div>

      {previewOpen ? <FilePreview file={file} /> : null}
    </li>
  );
}
