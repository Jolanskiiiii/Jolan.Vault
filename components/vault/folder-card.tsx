"use client";

import Link from "next/link";
import type { Route } from "next";
import { FolderInput, FolderOpen, Layers, Pencil, Trash2 } from "lucide-react";
import type { FolderStats, SubtreeStats } from "@/lib/data/vault";
import type { Folder } from "@/types/models";
import { ActionMenu } from "@/components/vault/action-menu";
import { cn, formatBytes } from "@/lib/utils";

export type FolderCardProps = {
  folder: Folder;
  /** Direct children plus the recursive totals shown in the delete confirmation. */
  stats: FolderStats;
  subtree: SubtreeStats;
  onRename: () => void;
  onMove: () => void;
  onDelete: () => void;
};

export function FolderCard({ folder, stats, subtree, onRename, onMove, onDelete }: FolderCardProps) {
  const held = [
    subtree.folders > 0 ? `${subtree.folders} subfolder${subtree.folders === 1 ? "" : "s"}` : "",
    `${stats.files} file${stats.files === 1 ? "" : "s"}`,
    stats.bytes > 0 ? formatBytes(stats.bytes) : "",
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="relative rounded-md border border-border bg-surface transition-colors duration-150 hover:border-border-strong hover:bg-surface-elevated">
      <Link
        href={`/dashboard/vault/${folder.id}` as Route}
        aria-label={`Open folder ${folder.name}`}
        className="absolute inset-0 z-0 rounded-md"
      />

      <div className="pointer-events-none relative flex items-start gap-3 p-4">
        <FolderOpen className="mt-0.5 size-4 shrink-0 text-foreground-subtle" aria-hidden />

        <div className="min-w-0 flex-1">
          <p className="truncate text-sm text-foreground">{folder.name}</p>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-foreground-muted">
            {subtree.folders > 0 ? <Layers className="size-3 shrink-0" aria-hidden /> : null}
            {held}
          </p>
          {folder.description ? (
            <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-foreground-subtle">
              {folder.description}
            </p>
          ) : null}
        </div>

        <div className={cn("pointer-events-auto relative z-10 -mt-1 -mr-1")}>
          <ActionMenu
            label={`Actions for ${folder.name}`}
            items={[
              { label: "Rename", icon: Pencil, onSelect: onRename },
              { label: "Move to folder", icon: FolderInput, onSelect: onMove },
              {
                label: "Delete folder",
                icon: Trash2,
                onSelect: onDelete,
                tone: "danger",
              },
            ]}
          />
        </div>
      </div>
    </div>
  );
}
