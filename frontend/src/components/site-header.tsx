"use client";

import { Menu, Plus, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";

const navigation = [
  { label: "Find a ride", href: "/search" },
  { label: "How it works", href: "/#how-it-works" },
  { label: "Safety", href: "/#safety" },
];
const publishHref = "/dashboard/driver#publish";

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const menuButton = useRef<HTMLButtonElement>(null);

  return (
    <header
      className="border-b border-border/65 bg-white"
      onKeyDown={(event) => {
        if (open && event.key === "Escape") {
          setOpen(false);
          menuButton.current?.focus();
        }
      }}
    >
      <div className="mx-auto flex h-[4.5rem] max-w-7xl items-center justify-between gap-4 px-4 sm:px-8">
        <Brand />
        <nav
          aria-label="Main navigation"
          className="hidden items-center gap-8 lg:flex"
        >
          {navigation.map(({ label, href }) => (
            <Link
              key={href}
              href={href}
              aria-current={pathname === href ? "page" : undefined}
              className="rounded-sm text-sm font-semibold text-muted-foreground hover:text-primary-strong aria-[current=page]:text-primary-strong"
            >
              {label}
            </Link>
          ))}
        </nav>
        <div className="hidden items-center gap-3 lg:flex">
          <Button asChild variant="ghost">
            <Link href="/login">Log in</Link>
          </Button>
          <Button asChild>
            <Link href={publishHref}>
              <Plus className="size-4" aria-hidden="true" />
              Publish a ride
            </Link>
          </Button>
        </div>
        <Button
          ref={menuButton}
          type="button"
          variant="outline"
          size="icon"
          className="lg:hidden"
          aria-expanded={open}
          aria-controls="mobile-navigation"
          aria-label={open ? "Close navigation" : "Open navigation"}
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
        aria-label="Mobile navigation"
        hidden={!open}
        className="border-t border-border px-4 py-4 lg:hidden"
      >
        <div className="mx-auto grid max-w-7xl gap-1">
          {[...navigation, { label: "Log in", href: "/login" }].map(
            ({ label, href }) => (
              <Link
                key={href}
                href={href}
                onClick={() => setOpen(false)}
                className="rounded-xl px-4 py-3 font-semibold hover:bg-muted"
              >
                {label}
              </Link>
            ),
          )}
          <Button asChild className="mt-2">
            <Link onClick={() => setOpen(false)} href={publishHref}>
              <Plus className="size-4" aria-hidden="true" />
              Publish a ride
            </Link>
          </Button>
        </div>
      </nav>
    </header>
  );
}
