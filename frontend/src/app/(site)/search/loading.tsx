import { Copy } from "@/components/language";
import { Skeleton } from "@/components/ui/skeleton";

export default function SearchLoading() {
  return (
    <div
      className="mx-auto max-w-7xl px-4 py-9 sm:px-8 sm:py-13"
      role="status"
      aria-busy="true"
    >
      <span className="sr-only">
        <Copy text={"Loading ride results"} />
      </span>
      <Skeleton className="h-12 w-68 max-w-full" />
      <Skeleton className="mt-6 h-28 w-full lg:h-20" />
      <div className="mx-auto mt-8 grid max-w-4xl gap-4">
        <Skeleton className="h-14 w-full" />
        {[0, 1, 2].map((index) => (
          <Skeleton key={index} className="h-44 w-full" />
        ))}
      </div>
    </div>
  );
}
