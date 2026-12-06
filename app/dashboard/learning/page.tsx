import { Suspense } from "react";
import Link from "next/link";
import type { Route } from "next";
import { BookOpenCheck, Filter, FolderOpen, Sparkles } from "lucide-react";
import { requireOwner } from "@/lib/auth/dal";
import { categoryNameMap, listCategories } from "@/lib/data/categories";
import type { CategoryOption } from "@/components/categories/category-picker";
import {
  describeProgress,
  getResourceStatusCounts,
  listFileOptions,
  listResources,
  listResourceTags,
  readFavoriteParam,
  readIdParam,
  readOrderParam,
  readStatusParam,
  readTagParam,
  readTextParam,
  type ResourceFilter,
} from "@/lib/data/learning";
import type { BadgeTone } from "@/components/ui/status";
import { buttonClasses } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/surface";
import { Badge, EmptyState, ErrorState, ProgressBar, SkeletonRows } from "@/components/ui/status";
import { ResourceAddDialog } from "@/components/learning/resource-add-dialog";
import { ResourceCard } from "@/components/learning/resource-card";
import { ResourceFilters } from "@/components/learning/resource-filters";
import { RESOURCE_LABELS, RESOURCE_TONES } from "@/components/learning/resource-labels";
import { truncate } from "@/lib/utils";
import { COLLECTIONS, RESOURCE_STATUSES, type Resource } from "@/types/models";

export const metadata = { title: "Learning Hub" };

type SearchParams = Record<string, string | string[] | undefined>;

const BASE = "/dashboard/learning";
const KEYS = ["status", "category", "tag", "favorite", "order", "q"] as const;

/**
 * Only the keys this page understands are carried forward, and a repeated key
 * collapses to its first value, so a hand-edited URL cannot smuggle parameters
 * into the filter links.
 */
function toParams(query: SearchParams): URLSearchParams {
  const params = new URLSearchParams();
  for (const key of KEYS) {
    const value = Array.isArray(query[key]) ? query[key][0] : query[key];
    if (value) params.set(key, value);
  }
  return params;
}

function stageHref(params: URLSearchParams, status: string | null): Route {
  const next = new URLSearchParams(params);
  if (status) next.set("status", status);
  else next.delete("status");
  const query = next.toString();
  return (query ? `${BASE}?${query}` : BASE) as Route;
}

export default async function LearningHubPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const owner = await requireOwner();
  const query = await searchParams;
  const params = toParams(query);

  const filter: ResourceFilter = {
    status: readStatusParam(query.status),
    categoryId: readIdParam(query.category),
    tag: readTagParam(query.tag),
    favorite: readFavoriteParam(query.favorite),
    q: readTextParam(query.q),
    order: readOrderParam(query.order),
  };

  let resources: Resource[] | null = null;
  let counts: Awaited<ReturnType<typeof getResourceStatusCounts>> | null = null;
  try {
    [resources, counts] = await Promise.all([
      listResources(owner.uid, filter),
      getResourceStatusCounts(owner.uid),
    ]);
  } catch (error) {
    console.error(`[learning] ${COLLECTIONS.resources} read failed`, error);
  }

  // These four only widen or narrow the choices on offer, so a failure falls back
  // to an empty list rather than hiding the resources the owner can see.
  const [tags, categories, files, names] = await Promise.all([
    listResourceTags(owner.uid).catch(() => []),
    listCategories(owner.uid, "resource").catch(() => []),
    listFileOptions(owner.uid).catch(() => []),
    categoryNameMap(owner.uid).catch(() => ({}) as Record<string, string>),
  ]);

  const categoryOptions = categories.map((category) => ({ value: category.id, label: category.name }));
  const fileOptions = files.map((file) => ({ id: file.id, name: file.name }));

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader
        title="Learning Hub"
        description="Courses, articles, books and references, tracked by stage. Files themselves stay in My Vault — a resource can link to one."
        actions={
          <ResourceAddDialog
            ownerId={owner.uid}
            categories={categories}
            files={fileOptions}
          />
        }
      />

      {resources === null || counts === null ? (
        <ErrorState
          className="mt-6"
          title="The Learning Hub could not be read"
          message="Firestore is unreachable or the workspace backend is not configured. Nothing was changed."
          action={
            <Link href={BASE as Route} className={buttonClasses("secondary", "sm")}>
              Try again
            </Link>
          }
        />
      ) : (
        <HubContents
          counts={counts}
          resources={resources}
          filter={filter}
          params={params}
          tags={tags}
          ownerId={owner.uid}
          categories={categories}
          categoryOptions={categoryOptions}
          fileOptions={fileOptions}
          names={names}
        />
      )}
    </div>
  );
}

function HubContents({
  counts,
  resources,
  filter,
  params,
  tags,
  ownerId,
  categories,
  categoryOptions,
  fileOptions,
  names,
}: {
  counts: Awaited<ReturnType<typeof getResourceStatusCounts>>;
  resources: Resource[];
  filter: ResourceFilter;
  params: URLSearchParams;
  tags: Array<{ tag: string; count: number }>;
  ownerId: string;
  categories: CategoryOption[];
  categoryOptions: Array<{ value: string; label: string }>;
  fileOptions: Array<{ id: string; name: string }>;
  names: Record<string, string>;
}) {
  const progress = describeProgress(counts);

  return (
    <>
      <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <CountCard
          href={stageHref(params, null)}
          label="Everything"
          count={counts.total}
          active={!filter.status}
          icon={Sparkles}
        />
        {RESOURCE_STATUSES.map((status) => (
          <CountCard
            key={status}
            href={stageHref(params, status)}
            label={RESOURCE_LABELS[status]}
            count={counts.counts[status]}
            tone={RESOURCE_TONES[status]}
            active={filter.status === status}
          />
        ))}
      </div>

      <div className="mt-4 rounded-md border border-border bg-surface px-4 py-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-sm text-foreground">
            {progress.tracked === 0
              ? "Nothing in progress yet"
              : `${progress.completed} of ${progress.tracked} finished`}
          </p>
          <p className="text-xs text-foreground-subtle">
            {progress.tracked === 0
              ? "Completion appears once a resource is saved"
              : `${progress.archived} archived, excluded from this figure`}
          </p>
        </div>
        <ProgressBar
          className="mt-3"
          value={progress.rate}
          tone={progress.tracked === 0 ? "neutral" : "accent"}
          label={progress.tracked === 0 ? undefined : "Completed"}
        />
      </div>

      <div className="mt-4">
        <Suspense fallback={<SkeletonRows rows={2} />}>
          <ResourceFilters categories={categoryOptions} tags={tags} />
        </Suspense>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <p aria-live="polite" className="text-sm text-foreground-muted">
          {filter.q
            ? `${resources.length} match${resources.length === 1 ? "" : "es"} for “${truncate(filter.q, 40)}”`
            : `${resources.length} resource${resources.length === 1 ? "" : "s"}${
                filter.status ? ` in ${RESOURCE_LABELS[filter.status]}` : ""
              }${filter.favorite ? " · favourites only" : ""}${
                filter.categoryId && names[filter.categoryId]
                  ? ` · ${names[filter.categoryId]}`
                  : ""
              }${filter.tag ? ` · #${filter.tag}` : ""}`}
        </p>
        {filter.q ? (
          <p className="text-xs text-foreground-subtle">
            Text search covers the 200 most recently touched resources.
          </p>
        ) : null}
      </div>

      {resources.length === 0 ? (
        <div className="mt-4">
          {counts.total === 0 ? (
            <EmptyState
              icon={BookOpenCheck}
              title="The hub is empty"
              description="Save the things you mean to work through: a course, a chapter, the article you keep opening and closing."
              action={
                <Link href={`${BASE}/new` as Route} className={buttonClasses("secondary", "sm")}>
                  Add your first resource
                </Link>
              }
            />
          ) : (
            <EmptyState
              icon={Filter}
              title="No resources match these filters"
              description="Nothing in this stage, category or tag fits. Clear the filters to see everything again."
              action={
                <Link href={BASE as Route} className={buttonClasses("secondary", "sm")}>
                  Clear filters
                </Link>
              }
            />
          )}
        </div>
      ) : (
        <ul className="mt-4 flex flex-col gap-3">
          {resources.map((resource) => (
            <ResourceCard
              key={resource.id}
              resource={resource}
              ownerId={ownerId}
              categories={categories}
              files={fileOptions}
              categoryName={resource.categoryId ? (names[resource.categoryId] ?? null) : null}
            />
          ))}
        </ul>
      )}

      <p className="mt-8 flex flex-wrap items-center gap-2 text-xs text-foreground-subtle">
        <FolderOpen className="size-3.5" aria-hidden />
        Linked files live in
        <Link href="/dashboard/vault" className="text-accent underline underline-offset-2">
          My Vault
        </Link>
        and are never copied here.
      </p>
    </>
  );
}

function CountCard({
  href,
  label,
  count,
  active,
  tone,
  icon: Icon,
}: {
  href: Route;
  label: string;
  count: number;
  active: boolean;
  tone?: BadgeTone;
  icon?: typeof Sparkles;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "true" : undefined}
      className={[
        "block rounded-md border px-4 py-3 transition-colors duration-150",
        active
          ? "border-accent/45 bg-accent/12"
          : "border-border bg-surface hover:border-border-strong hover:bg-surface-elevated",
      ].join(" ")}
    >
      <span className="flex items-center gap-2 text-xs tracking-wide text-foreground-muted uppercase">
        {Icon ? <Icon className="size-3.5" aria-hidden /> : null}
        {label}
      </span>
      <span className="mt-2 flex items-baseline gap-2">
        <span className="font-display text-3xl text-foreground tabular-nums">{count}</span>
        {tone && count === 0 ? <Badge tone="neutral">none</Badge> : null}
      </span>
    </Link>
  );
}
