import Link from "next/link";
import { Brand } from "@/components/brand";

export function SiteFooter() {
  return (
    <footer className="border-t border-border bg-white">
      <div className="mx-auto flex max-w-7xl flex-col gap-8 px-4 py-9 sm:px-8 md:flex-row md:items-center md:justify-between">
        <div>
          <Brand />
          <p className="mt-2 text-sm text-muted-foreground">
            Safar bhi, saath bhi.
          </p>
        </div>
        <nav
          aria-label="Footer navigation"
          className="flex flex-wrap gap-x-6 gap-y-3 text-sm font-semibold text-muted-foreground"
        >
          <Link href="/search" className="hover:text-primary-strong">
            Find a ride
          </Link>
          <Link
            href="/dashboard/driver#publish"
            className="hover:text-primary-strong"
          >
            Publish a ride
          </Link>
          <Link href="/#safety" className="hover:text-primary-strong">
            Safety
          </Link>
          <Link href="/#faq" className="hover:text-primary-strong">
            FAQ
          </Link>
        </nav>
        <p className="text-sm text-muted-foreground">
          ChalSaath · Intercity carpooling
        </p>
      </div>
    </footer>
  );
}
