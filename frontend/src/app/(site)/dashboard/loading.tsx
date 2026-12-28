import { Copy } from "@/components/language";
import { Skeleton } from "@/components/ui/skeleton";

export default function DashboardLoading() {
  return (
    <div
      className="mx-auto grid max-w-[1216px] gap-6 px-4 py-7 sm:px-8 sm:py-12"
      role="status"
      aria-busy="true"
    >
      <span className="sr-only">
        <Copy text={"Loading your trips"} />
      </span>
      <Skeleton className="h-14 w-56 max-w-full bg-muted" />
      <Skeleton className="h-12 bg-muted" />
      <div className="grid gap-5 lg:grid-cols-[1fr_.56fr]">
        {[0, 1].map((i) => (
          <div
            key={i}
            className="grid gap-4 rounded-2xl border border-border bg-card p-5"
          >
            <Skeleton className="h-7 w-2/3 bg-muted" />
            <Skeleton className="h-4 w-1/2 bg-muted" />
            <Skeleton className="h-4 w-3/4 bg-muted" />
            <Skeleton className="mt-4 h-11 bg-muted" />
          </div>
        ))}
      </div>
    </div>
  );
}
