import { Route } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

export function Brand({ inverse = false }: { inverse?: boolean }) {
  return (
    <Link
      href="/"
      className="inline-flex w-fit items-center gap-2.5 rounded-sm"
      aria-label="ChalSaath home"
    >
      <span
        className={cn(
          "grid size-9 place-items-center rounded-xl bg-foreground text-green-200",
          inverse && "bg-green-200 text-foreground",
        )}
      >
        <Route className="size-5" strokeWidth={2.35} aria-hidden="true" />
      </span>
      <span
        className={cn(
          "font-display text-[1.4rem] font-extrabold tracking-[-0.07em]",
          inverse && "text-white",
        )}
      >
        Chal
        <span className={inverse ? "text-green-200" : "text-primary-strong"}>
          Saath
        </span>
      </span>
    </Link>
  );
}
