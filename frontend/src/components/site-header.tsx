"use client";
import { useLanguage } from "./language";

import { Menu, X, Search, UserRound, House, CarFront } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";

const navigation = [
  { label: "Find a ride", href: "/search" },
  { label: "Publish a ride", href: "/dashboard/driver#publish" },
  { label: "How it works", href: "/#how-it-works" },
  { label: "Safety", href: "/#safety" },
] as const;
const publishHref = "/dashboard/driver#publish";

export function SiteHeader({
  signedIn,
  sandbox,
}: {
  signedIn: boolean;
  sandbox: boolean;
}) {
  const { language, t, translate } = useLanguage();
  const account = signedIn
    ? { label: "My trips" as const, href: "/dashboard/passenger" }
    : { label: "Log in" as const, href: "/login" };
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const menuButton = useRef<HTMLButtonElement>(null);

  return (
    <header
      lang={language}
      className="bg-black text-white [--ring:white]"
      onKeyDown={(event) => {
        if (open && event.key === "Escape") {
          setOpen(false);
          menuButton.current?.focus();
        }
      }}
    >
      <div className="mx-auto flex h-16 max-w-[1360px] items-center gap-2 px-4 sm:px-8">
        <div className="flex items-center gap-2 max-[379px]:flex-col max-[379px]:items-start max-[379px]:gap-0">
          <Brand />
          {sandbox && (
            <span className="rounded-full border border-white/40 px-2 py-1 text-[10px] font-medium text-white/80 max-[379px]:border-0 max-[379px]:p-0">
              Sandbox
            </span>
          )}
        </div>
        <nav
          aria-label={t("Main navigation")}
          className="ml-4 hidden items-center lg:flex"
        >
          {navigation.map(({ label, href }) => (
            <Link
              key={href}
              href={href}
              aria-current={pathname === href ? "page" : undefined}
              className="rounded-full px-3 py-2 text-sm font-medium hover:bg-white/20 aria-[current=page]:bg-white/15"
            >
              {t(label)}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1 text-sm font-medium">
          <Link
            href="/#faq"
            className="hidden rounded-full px-3 py-2 hover:bg-white/20 lg:inline-flex"
          >
            {translate("Help")}
          </Link>
          <Link
            href={account.href}
            className="hidden rounded-full px-3 py-2 hover:bg-white/20 sm:inline-flex"
          >
            {t(account.label)}
          </Link>
          <Link
            href={signedIn ? "/dashboard/driver" : "/register"}
            onClick={() => setOpen(false)}
            className="rounded-full bg-neutral-50 px-4 py-2 text-black max-[379px]:px-3 hover:bg-neutral-200"
          >
            {signedIn ? translate("Driver") : translate("Sign up")}
          </Link>
        </div>
        <Button
          ref={menuButton}
          type="button"
          variant="ghost"
          size="icon"
          className="rounded-full text-white hover:bg-white/20 lg:hidden"
          aria-expanded={open}
          aria-controls="mobile-navigation"
          aria-label={open ? t("Close navigation") : t("Open navigation")}
          onClick={() => setOpen(!open)}
        >
          {open ? (
            <X className="size-5" aria-hidden="true" />
          ) : (
            <Menu className="size-5" aria-hidden="true" />
          )}
        </Button>
      </div>
      <nav
        id="mobile-navigation"
        aria-label={t("Mobile navigation")}
        hidden={!open}
        inert={!open}
        className="border-t border-white/20 px-4 py-4 lg:hidden"
      >
        <div className="mx-auto grid max-w-7xl gap-1">
          {[...navigation, account].map(({ label, href }) => (
            <Link
              key={href}
              href={href}
              onClick={() => setOpen(false)}
              className="rounded-lg px-4 py-3 font-medium hover:bg-white/20"
            >
              {t(label)}
            </Link>
          ))}
        </div>
      </nav>
      <nav
        aria-label={t("Quick links")}
        className="[--ring:var(--foreground)] fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-border bg-card px-2 pt-2 pb-[max(.5rem,env(safe-area-inset-bottom))] lg:hidden"
      >
        {[
          { label: "Home" as const, href: "/", icon: House },
          { label: "Search" as const, href: "/search", icon: Search },
          { label: "Publish" as const, href: publishHref, icon: CarFront },
          { ...account, icon: UserRound },
        ].map(({ label, href, icon: Icon }) => (
          <Link
            href={href}
            key={href}
            onClick={() => setOpen(false)}
            aria-current={pathname === href.split("#")[0] ? "page" : undefined}
            className="grid min-h-12 place-items-center rounded-xl text-xs font-semibold text-muted-foreground aria-[current=page]:bg-muted aria-[current=page]:text-primary-strong"
          >
            <Icon aria-hidden="true" className="size-5" />
            {t(label)}
          </Link>
        ))}
      </nav>
    </header>
  );
}
