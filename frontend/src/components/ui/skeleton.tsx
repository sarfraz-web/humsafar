import { cn } from "@/lib/utils";

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "rounded-xl bg-green-100/75 motion-safe:animate-pulse",
        className,
      )}
      aria-hidden="true"
    />
  );
}
