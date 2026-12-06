"use client";

import { useMemo, useState } from "react";
import type { Folder } from "@/types/models";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/form";

type Option = { value: string; label: string };

const ROOT_VALUE = "";
const ROOT_LABEL = "Vault root";

/**
 * Flattens the folder tree into an indented `<select>`, which keeps the platform
 * keyboard behaviour (type-ahead, arrows, Escape) instead of reinventing a tree
 * widget. Folders that would create a cycle are left out entirely.
 */
function buildOptions(folders: Folder[], excludeIds: Set<string>): Option[] {
  const byParent = new Map<string, Folder[]>();
  for (const folder of folders) {
    if (excludeIds.has(folder.id)) continue;
    const key = folder.parentId ?? ROOT_VALUE;
    byParent.set(key, [...(byParent.get(key) ?? []), folder]);
  }

  const options: Option[] = [{ value: ROOT_VALUE, label: ROOT_LABEL }];
  const listed = new Set<string>();

  const walk = (key: string, depth: number) => {
    if (depth > 12) return;
    const children = [...(byParent.get(key) ?? [])].sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
    );
    for (const child of children) {
      if (listed.has(child.id)) continue;
      listed.add(child.id);
      options.push({ value: child.id, label: `${"» ".repeat(depth)}${child.name}` });
      walk(child.id, depth + 1);
    }
  };

  walk(ROOT_VALUE, 0);

  // A folder whose parent document is missing would otherwise be unreachable.
  for (const folder of folders) {
    if (excludeIds.has(folder.id) || listed.has(folder.id)) continue;
    options.push({ value: folder.id, label: `${folder.name} (unfiled parent)` });
  }

  return options;
}

export function MoveDialog({
  open,
  onClose,
  onMove,
  title,
  description,
  folders,
  excludeIds = [],
  currentValue,
  isPending = false,
}: {
  open: boolean;
  onClose: () => void;
  onMove: (targetParentId: string | null) => void;
  title: string;
  description?: string;
  folders: Folder[];
  /** The folder being moved plus everything below it: a folder cannot live inside itself. */
  excludeIds?: string[];
  currentValue: string | null;
  isPending?: boolean;
}) {
  const [value, setValue] = useState(currentValue ?? ROOT_VALUE);
  const [wasOpen, setWasOpen] = useState(open);
  const options = useMemo(
    () => buildOptions(folders, new Set(excludeIds)),
    [folders, excludeIds],
  );

  // Every opening starts from where the item actually lives, not from the last
  // cancelled choice.
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) setValue(currentValue ?? ROOT_VALUE);
  }

  const alreadyHere = value === (currentValue ?? ROOT_VALUE);

  return (
    <Dialog
      open={open}
      onClose={isPending ? () => undefined : onClose}
      title={title}
      description={description}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isPending}>
            Cancel
          </Button>
          <Button onClick={() => onMove(value === ROOT_VALUE ? null : value)} disabled={alreadyHere} isPending={isPending}>
            Move
          </Button>
        </>
      }
    >
      <Select
        label="Destination"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        options={options}
        hint={alreadyHere ? "This is where it already lives." : undefined}
      />
    </Dialog>
  );
}
