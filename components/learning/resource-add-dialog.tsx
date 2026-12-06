"use client";

import { useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { ResourceForm } from "@/components/learning/resource-form";
import type { CategoryOption } from "@/components/categories/category-picker";

/**
 * The add dialog on the hub list. The same `ResourceForm` backs the full
 * /dashboard/learning/new page, so the two entry points cannot disagree about
 * which fields exist.
 */
export function ResourceAddDialog({
  ownerId,
  categories,
  files,
}: {
  ownerId: string;
  categories?: CategoryOption[];
  files: Array<{ id: string; name: string }>;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus className="size-4" aria-hidden />
        Add resource
      </Button>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Add a resource"
        description="Courses, articles, books and references you intend to work through."
        size="lg"
        footer={
          <Link
            href="/dashboard/learning/new"
            className="mr-auto text-xs text-foreground-muted underline-offset-2 hover:text-foreground hover:underline"
          >
            Or open the full page
          </Link>
        }
      >
        {open ? (
          <ResourceForm
            ownerId={ownerId}
            categories={categories}
            files={files}
            onCancel={() => setOpen(false)}
          />
        ) : null}
      </Dialog>
    </>
  );
}
