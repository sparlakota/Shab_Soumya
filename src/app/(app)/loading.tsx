import { Skeleton } from "@/components/ui/skeleton";

// Shown the instant a link is tapped, while the next page fetches its data.
export default function Loading() {
  return (
    <div className="mx-auto max-w-5xl space-y-4 px-5 py-8 sm:px-8 sm:py-12" aria-label="Loading">
      <Skeleton className="h-10 w-48" />
      <Skeleton className="h-4 w-64" />
      <Skeleton className="h-64 w-full" />
      <Skeleton className="h-32 w-full" />
    </div>
  );
}
