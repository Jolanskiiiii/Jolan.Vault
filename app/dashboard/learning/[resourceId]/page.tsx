import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  CalendarClock,
  ExternalLink,
  FolderLock,
  Tag,
} from "lucide-react";
import { getSessionOwner, requireOwner } from "@/lib/auth/dal";
import { categoryNameMap, listCategories } from "@/lib/data/categories";
import {
  getFileOption,
  getResource,
  listFileOptions,
  type FileOption,
} from "@/lib/data/learning";
import {
  ResourceDeleteButton,
  ResourceEditButton,
} from "@/components/learning/resource-actions";
import { FileLinkDialog } from "@/components/learning/file-link-dialog";
import { StatusControls } from "@/components/learning/status-controls";
import {
  RESOURCE_HINTS,
  RESOURCE_LABELS,
  RESOURCE_TONES,
} from "@/components/learning/resource-labels";
import { MarkdownBody } from "@/components/editor/markdown-body";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/surface";
import { Badge, EmptyState, ErrorState } from "@/components/ui/status";
import { buttonClasses } from "@/components/ui/button";
import { formatDate, relativeTime } from "@/lib/utils";
import { COLLECTIONS, type Resource } from "@/types/models";

type Props = { params: Promise<{ resourceId: string }> };

export async function generateMetadata({ params }: Props) {
  const { resourceId } = await params;
  const owner = await getSessionOwner();
  if (!owner) return { title: "Resource" };
  const resource = await getResource(owner.uid, resourceId).catch(() => null);
  return { title: resource ? resource.title : "Resource" };
}

export default async function ResourceDetailPage({ params }: Props) {
  const owner = await requireOwner();
  const { resourceId } = await params;

  let resource: Resource | null | undefined;
  let files: FileOption[] = [];
  let categories: Awaited<ReturnType<typeof listCategories>> = [];
  let names: Record<string, string> = {};
  let failed = false;

  try {
    resource = await getResource(owner.uid, resourceId);
    [files, categories, names] = await Promise.all([
      listFileOptions(owner.uid).catch(() => []),
      listCategories(owner.uid, "resource").catch(() => []),
      categoryNameMap(owner.uid).catch(() => ({} as Record<string, string>)),
    ]);
  } catch (error) {
    failed = true;
    console.error(`[learning] ${COLLECTIONS.resources} detail read failed`, error);
  }

  const fileOptions = files.map((file) => ({ id: file.id, name: file.name }));

  let linkedFile: FileOption | null = null;
  if (resource?.fileId) {
    linkedFile =
      files.find((file) => file.id === resource.fileId) ??
      (await getFileOption(owner.uid, resource.fileId).catch(() => null));
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 lg:px-8">
      <Link
        href="/dashboard/learning"
        className="inline-flex items-center gap-1.5 text-sm text-foreground-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        <ArrowLeft className="size-4" aria-hidden /> Back to the hub
      </Link>

      {failed ? (
        <ErrorState
          className="mt-6"
          title="This resource could not be read"
          message="Firestore is unreachable or the workspace backend is not configured. Nothing was changed."
        />
      ) : !resource ? (
        <EmptyState
          className="mt-6"
          icon={BookOpen}
          title="No such resource"
          description="It was deleted, or it never existed under this account. Only your own records are ever read."
          action={
            <Link href="/dashboard/learning" className={buttonClasses("secondary", "sm")}>
              Back to the hub
            </Link>
          }
        />
      ) : (
        <>
          <PageHeader
            className="mt-6"
            title={resource.title}
            description={
              <span className="flex flex-wrap items-center gap-2 text-sm text-foreground-muted">
                <Badge tone={RESOURCE_TONES[resource.status]}>{RESOURCE_LABELS[resource.status]}</Badge>
                {resource.categoryId && names[resource.categoryId] ? (
                  <span>{names[resource.categoryId]}</span>
                ) : null}
                <span aria-hidden>·</span>
                <span>Updated {relativeTime(resource.updatedAt)}</span>
              </span>
            }
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <ResourceEditButton
                  resourceId={resource.id}
                  ownerId={owner.uid}
                  title={resource.title}
                  initial={{
                    title: resource.title,
                    url: resource.url ?? undefined,
                    summary: resource.summary || undefined,
                    status: resource.status,
                    categoryId: resource.categoryId,
                    tags: resource.tags,
                    favorite: resource.favorite,
                    fileId: resource.fileId,
                  }}
                  categories={categories}
                  files={fileOptions}
                />
                <FileLinkDialog
                  resourceId={resource.id}
                  files={files.map((file) => ({
                    id: file.id,
                    name: file.name,
                    sizeLabel: file.sizeLabel,
                  }))}
                  currentFileId={resource.fileId}
                />
                <ResourceDeleteButton
                  resourceId={resource.id}
                  title={resource.title}
                  hasLinkedFile={Boolean(resource.fileId)}
                />
              </div>
            }
          />

          <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="flex min-w-0 flex-col gap-4">
              <Card>
                <CardHeader
                  title="Notes"
                  description={
                    resource.url
                      ? "Markdown is supported. The source text is rendered as elements, never injected."
                      : undefined
                  }
                />
                <CardBody>
                  {resource.summary ? (
                    <MarkdownBody source={resource.summary} />
                  ) : (
                    <p className="text-sm text-foreground-muted">
                      No notes yet. Use Edit to add what made this worth saving.
                    </p>
                  )}

                  {resource.url ? (
                    <a
                      href={resource.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-4 inline-flex items-center gap-1.5 text-sm text-accent underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2"
                    >
                      <ExternalLink className="size-3.5" aria-hidden />
                      Open the original
                    </a>
                  ) : null}
                </CardBody>
              </Card>

              {resource.tags.length > 0 ? (
                <Card>
                  <CardBody className="flex flex-wrap items-center gap-2">
                    <Tag className="size-3.5 text-foreground-subtle" aria-hidden />
                    {resource.tags.map((tag) => (
                      <Badge key={tag} tone="neutral">
                        #{tag}
                      </Badge>
                    ))}
                  </CardBody>
                </Card>
              ) : null}
            </div>

            <aside className="flex min-w-0 flex-col gap-4">
              <Card>
                <CardHeader title="Stage" description={RESOURCE_HINTS[resource.status]} />
                <CardBody>
                  <StatusControls resourceId={resource.id} status={resource.status} />
                  <dl className="mt-4 space-y-3 text-sm">
                    <StageRow label="Started" value={resource.startedAt} />
                    <StageRow label="Completed" value={resource.completedAt} />
                    <StageRow label="Saved" value={resource.createdAt} />
                    <StageRow label="Last touched" value={resource.updatedAt} />
                  </dl>
                </CardBody>
              </Card>

              <Card>
                <CardHeader title="Linked file" />
                <CardBody>
                  {linkedFile ? (
                    <div className="flex items-start gap-2 text-sm">
                      <FolderLock className="mt-0.5 size-4 shrink-0 text-foreground-subtle" aria-hidden />
                      <div className="min-w-0">
                        <p className="break-words text-foreground">{linkedFile.name}</p>
                        <p className="mt-0.5 text-xs text-foreground-subtle">
                          {linkedFile.sizeLabel} — the bytes live in My Vault, not here.
                        </p>
                        <Link
                          href="/dashboard/vault"
                          className="mt-1 inline-block text-xs text-accent underline underline-offset-2"
                        >
                          Find it in My Vault
                        </Link>
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm text-foreground-muted">
                      No file is linked. PDFs and notes stay in My Vault; this only points at one.
                    </p>
                  )}
                </CardBody>
              </Card>
            </aside>
          </div>
        </>
      )}
    </div>
  );
}

function StageRow({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-xs tracking-wide text-foreground-muted uppercase">{label}</dt>
      <dd className="flex items-center gap-1.5 text-sm text-foreground tabular-nums">
        {value ? <CalendarClock className="size-3.5 text-foreground-subtle" aria-hidden /> : null}
        {formatDate(value)}
      </dd>
    </div>
  );
}
