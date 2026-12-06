import { Skeleton } from "@/components/ui/status";

/** On-brand loading pockets: hairline boxes on the surface colour, no shimmer. */

export function TextSkeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div role="status" className="flex flex-col gap-3">
      <span className="sr-only">Loading</span>
      {Array.from({ length: lines }, (_, index) => (
        <Skeleton
          key={index}
          className={index === 0 ? "h-8 w-2/3" : "h-4 w-full max-w-prose"}
        />
      ))}
    </div>
  );
}

export function ProjectCardSkeleton() {
  return (
    <div role="status" className="flex flex-col gap-4">
      <span className="sr-only">Loading projects</span>
      {Array.from({ length: 3 }, (_, index) => (
        <div key={index} className="flex flex-col gap-3">
          <Skeleton className="aspect-[16/10] w-full rounded-md" />
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-3/4" />
        </div>
      ))}
    </div>
  );
}

export function ProjectGridSkeleton({ cards = 6 }: { cards?: number }) {
  return (
    <div role="status" className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
      <span className="sr-only">Loading projects</span>
      {Array.from({ length: cards }, (_, index) => (
        <div key={index} className="flex flex-col gap-3">
          <Skeleton className="aspect-[16/10] w-full rounded-md" />
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="h-4 w-full" />
          <div className="flex gap-2">
            <Skeleton className="h-5 w-16" />
            <Skeleton className="h-5 w-20" />
          </div>
        </div>
      ))}
    </div>
  );
}
