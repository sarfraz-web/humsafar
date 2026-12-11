import { Skeleton } from "@/components/ui/skeleton";

export default function RideLoading() {
  return (
    <div
      className="mx-auto max-w-6xl px-4 py-9 sm:px-8 sm:py-13"
      role="status"
      aria-busy="true"
    >
      <span className="sr-only">Loading ride details</span>
      <Skeleton className="h-10 w-65 max-w-full" />
      <Skeleton className="mt-6 h-14 w-full" />
      <div className="mt-5 grid gap-4 md:grid-cols-[1fr_.56fr]">
        <Skeleton className="h-80" />
        <Skeleton className="h-64" />
      </div>
    </div>
  );
}
