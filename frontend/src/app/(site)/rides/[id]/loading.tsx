import { Copy } from "@/components/language";
import { Skeleton } from "@/components/ui/skeleton";

export default function RideLoading() {
  return (
    <div
      className="mx-auto max-w-[1216px] px-4 py-6 sm:px-8 sm:py-10"
      role="status"
      aria-busy="true"
    >
      <span className="sr-only">
        <Copy text={"Loading ride details"} />
      </span>
      <Skeleton className="h-10 w-65 max-w-full" />
      <Skeleton className="mt-6 h-14 w-full" />
      <div className="mt-5 grid gap-4 lg:grid-cols-[1fr_.75fr]">
        <Skeleton className="h-80" />
        <Skeleton className="h-64" />
      </div>
    </div>
  );
}
