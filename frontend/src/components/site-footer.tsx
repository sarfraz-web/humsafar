import { Copy } from "@/components/language";
import { Language } from "./language";
import { Appearance } from "./device";
import Link from "next/link";
import { Brand } from "@/components/brand";

export function SiteFooter() {
  return (
    <footer className="bg-black text-white [--ring:white]">
      <div className="mx-auto flex max-w-7xl flex-col gap-8 px-4 py-14 sm:px-8 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <Brand />
          <p className="mt-2 text-sm text-neutral-300">
            <Copy text={"Safar bhi, saath bhi."} />
          </p>
        </div>
        <div className="grid gap-2 [&_select]:bg-neutral-800 [&_select]:border-neutral-600 [&_select]:text-white">
          <Appearance />
          <Language />
        </div>
        <nav
          aria-label="Footer navigation"
          className="flex flex-wrap gap-x-6 gap-y-3 text-sm font-semibold text-neutral-300"
        >
          <Link href="/search" className="hover:text-white hover:underline">
            <Copy text={"Find a ride"} />
          </Link>
          <Link
            href="/dashboard/driver#publish"
            className="hover:text-white hover:underline"
          >
            <Copy text={"Publish a ride"} />
          </Link>
          <Link href="/#safety" className="hover:text-white hover:underline">
            <Copy text={"Safety"} />
          </Link>
          <Link href="/#faq" className="hover:text-white hover:underline">
            <Copy text={"FAQ"} />
          </Link>
        </nav>
        <p className="text-sm text-neutral-300">
          <Copy text={"HumSafar · Intercity carpooling"} />
        </p>
      </div>
    </footer>
  );
}
