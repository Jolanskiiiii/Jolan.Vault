"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Star, Trash2 } from "lucide-react";
import { deleteSnippet, setLanguage, toggleFavorite } from "@/lib/actions/snippets";
import { Button, IconButton } from "@/components/ui/button";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { SnippetForm, type SnippetFormInitial } from "@/components/snippets/snippet-form";
import { LANGUAGE_LIST, languageLabel } from "@/components/snippets/language-labels";
import type { CategoryOption } from "@/components/categories/category-picker";
import { truncate } from "@/lib/utils";
import type { CodeLanguage, Snippet } from "@/types/models";

type Props = {
  snippet: Snippet;
  /** Pre-rendered options for the shared CategoryPicker; omit to let it self-load. */
  categories?: CategoryOption[];
};

/**
 * Everything that can change a snippet from its detail page: favourite, the
 * language tag (which is also what Shiki highlights with), edit and delete.
 * Actions take FormData; none of them ever run the stored code.
 */
export function SnippetActions({ snippet, categories }: Props) {
  const router = useRouter();
  const { notify } = useToast();
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [deleting, startDelete] = useTransition();

  const initial: SnippetFormInitial = {
    title: snippet.title,
    code: snippet.code,
    language: snippet.language,
    description: snippet.description,
    categoryId: snippet.categoryId,
    tags: snippet.tags,
    favorite: snippet.favorite,
  };

  function onFavorite() {
    const data = new FormData();
    data.set("id", snippet.id);
    void (async () => {
      const result = await toggleFavorite(data);
      if (result.ok) {
        notify("success", result.data.favorite ? "Added to favourites" : "Removed from favourites");
      } else {
        notify("error", result.error);
      }
    })();
  }

  function onLanguage(next: CodeLanguage) {
    if (next === snippet.language) return;
    const data = new FormData();
    data.set("id", snippet.id);
    data.set("language", next);
    void (async () => {
      const result = await setLanguage(data);
      if (result.ok) {
        notify("success", "Language updated", `Highlighted as ${languageLabel(next)}.`);
        router.refresh();
      } else {
        notify("error", result.error);
      }
    })();
  }

  function onDeleted() {
    startDelete(async () => {
      const result = await deleteSnippet(snippet.id);
      setConfirming(false);
      if (!result.ok) {
        notify("error", result.error);
        return;
      }
      notify("success", "Snippet deleted", `“${truncate(snippet.title, 40)}” was removed.`);
      router.push("/dashboard/snippets");
    });
  }

  return (
    <div className="flex flex-wrap items-end gap-3">
      <IconButton
        onClick={onFavorite}
        label={snippet.favorite ? "Remove from favourites" : "Add to favourites"}
        className={snippet.favorite ? "text-accent" : "text-foreground-muted"}
      >
        <Star className={snippet.favorite ? "size-4 fill-current" : "size-4"} aria-hidden />
      </IconButton>

      <div className="w-44">
        <Select
          label="Language"
          hint="Also decides how Shiki highlights the block below."
          value={snippet.language}
          onChange={(event) => onLanguage(event.target.value as CodeLanguage)}
          options={LANGUAGE_LIST.map((language) => ({
            value: language,
            label: languageLabel(language),
          }))}
        />
      </div>

      <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
        Edit
      </Button>

      <Button
        variant="ghost"
        size="sm"
        onClick={() => setConfirming(true)}
        className="text-foreground-muted hover:text-danger"
      >
        <Trash2 className="size-3.5" aria-hidden />
        Delete
      </Button>

      <Dialog
        open={editing}
        onClose={() => setEditing(false)}
        title="Edit snippet"
        description={truncate(snippet.title, 70)}
        size="lg"
      >
        {editing ? (
          <SnippetForm
            snippetId={snippet.id}
            initial={initial}
            ownerId={snippet.ownerId}
            categories={categories}
            onCancel={() => setEditing(false)}
          />
        ) : null}
      </Dialog>

      <ConfirmDialog
        open={confirming}
        title="Delete this snippet?"
        confirmLabel="Delete snippet"
        isPending={deleting}
        onCancel={() => setConfirming(false)}
        onConfirm={onDeleted}
        body={
          <p>
            “{snippet.title}” and its stored code are permanently removed from the library.
            Categories and files elsewhere are untouched. This cannot be undone.
          </p>
        }
      />
    </div>
  );
}
