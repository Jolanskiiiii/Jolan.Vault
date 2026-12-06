"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { ProjectForm } from "@/components/projects/project-form";
import { updateProject } from "@/lib/actions/projects";
import type { Project } from "@/types/models";

/**
 * The detail page edits in place rather than sending the owner to a second URL,
 * and it reuses the same `ProjectForm` as the create page so validation, layout
 * and the editor behave identically in both places.
 */
export function EditProjectDialog({
  project,
  techSuggestions = [],
  coverSuggestions = [],
}: {
  project: Project;
  techSuggestions?: string[];
  coverSuggestions?: string[];
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        <Pencil className="size-4" />
        Edit
      </Button>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Edit project"
        description={project.title}
        size="xl"
      >
        <ProjectForm
          action={updateProject}
          values={{ ...project, projectId: project.id }}
          techSuggestions={techSuggestions}
          coverSuggestions={coverSuggestions}
          submitLabel="Save changes"
          onDone={() => setOpen(false)}
          onCancel={() => setOpen(false)}
        />
      </Dialog>
    </>
  );
}
