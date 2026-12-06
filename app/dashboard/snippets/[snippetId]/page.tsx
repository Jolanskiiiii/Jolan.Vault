import Link from "next/link";
import { ArrowLeft, Star, Tag } from "lucide-react";
import { getSessionOwner, requireOwner } from "@/lib/auth/dal";
import { categoryNameMap, listCategories } from "@/lib/data/categories";
import { getSnippet, highlightCode } from "@/lib/data/snippets";
import { CodeViewer } from "@/components/snippets/code-viewer";
import { SnippetActions } from "@/components/snippets/snippet-actions";
import { languageLabel } from "@/components/snippets/language-labels";
import { MarkdownBody } from "@/components/editor/markdown-body";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/surface";
import { Badge, EmptyState, ErrorState } from "@/components/ui/status";
import { buttonClasses } from "@/components/ui/button";
import { formatDate, relativeTime } from "@/lib/utils";
import { COLLECTIONS, type Snippet } from "@/types/models";

type Props = { params: Promise<{ snippetId: string }> };

export async function generateMetadata({ params }: Props) {
  const { snippetId } = await params;
  const owner = await getSessionOwner();
  if (!owner) return { title: "Snippet" };
  const snippet = await getSnippet(owner.uid, snippetId).catch(() => null);
  return { title: snippet ? snippet.title : "Snippet" };
}

export default async function SnippetDetailPage({ params }: Props) {
  const owner = await requireOwner();
  const { snippetId } = await params;

  let snippet: Snippet | null = null;
  let categories: Awaited<ReturnType<typeof listCategories>> = [];
  let names: Record<string, string> = {};
  let failed = false;

  try {
    snippet = await getSnippet(owner.uid, snippetId);
    [categories, names] = await Promise.all([
      listCategories(owner.uid, "snippet").catch(() => [] as Awaited<ReturnType<typeof listCategories>>),
      categoryNameMap(owner.uid).catch(() => ({}) as Record<string, string>),
    ]);
  } catch (error) {
    failed = true;
    console.error(`[snippets] ${COLLECTIONS.snippets} detail read failed`, error);
  }

  // Server-side only. Shiki tokenises the text; the result is its own HTML, and
  // the original code stays out of any other injection path. null means the
  // viewer falls back to plain escaped React text.
  const html = snippet ? await highlightCode(snippet.code, snippet.language) : null;

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 lg:px-8">
      <Link
        href="/dashboard/snippets"
        className="inline-flex items-center gap-1.5 text-sm text-foreground-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        <ArrowLeft className="size-4" aria-hidden /> Back to the library
      </Link>

      {failed ? (
        <ErrorState
          className="mt-6"
          title="This snippet could not be read"
          message="Firestore is unreachable or the workspace backend is not configured. Nothing was changed."
        />
      ) : !snippet ? (
        <EmptyState
          className="mt-6"
          icon={Tag}
          title="No such snippet"
          description="It was deleted, or it never existed under this account. Only your own records are ever read."
          action={
            <Link href="/dashboard/snippets" className={buttonClasses("secondary", "sm")}>
              Back to the library
            </Link>
          }
        />
      ) : (
        <>
          <PageHeader
            className="mt-6"
            title={
              <span className="flex flex-wrap items-center gap-2">
                {snippet.title}
                {snippet.favorite ? (
                  <Star className="size-4 fill-accent text-accent" aria-hidden />
                ) : null}
              </span>
            }
            description={
              <span className="flex flex-wrap items-center gap-2 text-sm text-foreground-muted">
                <Badge tone="neutral">{languageLabel(snippet.language)}</Badge>
                {snippet.categoryId && names[snippet.categoryId] ? (
                  <span>{names[snippet.categoryId]}</span>
                ) : null}
                <span aria-hidden>·</span>
                <span>Updated {relativeTime(snippet.updatedAt)}</span>
              </span>
            }
            actions={<SnippetActions snippet={snippet} categories={categories} />}
          />

          {snippet.description ? (
            <Card className="mt-6">
              <CardHeader title="Why this is kept" />
              <CardBody>
                <MarkdownBody source={snippet.description} />
              </CardBody>
            </Card>
          ) : null}

          <div className="mt-6">
            <CodeViewer code={snippet.code} language={snippet.language} html={html} />
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-foreground-subtle">
            {snippet.tags.length > 0 ? (
              <span className="flex flex-wrap items-center gap-1.5">
                <Tag className="size-3.5" aria-hidden />
                {snippet.tags.map((tag) => (
                  <Badge key={tag} tone="neutral">
                    #{tag}
                  </Badge>
                ))}
              </span>
            ) : null}
            <span>
              {snippet.code.length.toLocaleString()} characters ·{" "}
              {snippet.code.split("\n").length} lines
            </span>
            <span>Saved {formatDate(snippet.createdAt)}</span>
            <span>Stored as text and highlighted by Shiki — never executed.</span>
          </div>
        </>
      )}
    </div>
  );
}
