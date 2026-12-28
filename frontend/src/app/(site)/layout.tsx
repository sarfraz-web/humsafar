import { PageMotion } from "@/components/page-motion";
import { Copy } from "@/components/language";
import { backend, demo } from "@/lib/server-api";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export default async function SiteLayout({
  children,
}: {
  children: ReactNode;
}) {
  const signedIn =
    (await cookies()).has("humsafar_session") &&
    (await backend("me")
      .then((r) => r.ok)
      .catch(() => false));
  return (
    <div className="flex min-h-dvh flex-col pb-24 lg:pb-0">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-white focus:p-3"
      >
        <Copy text={"Skip to content"} />
      </a>
      <SiteHeader signedIn={signedIn} sandbox={demo} />
      <PageMotion>{children}</PageMotion>
      <SiteFooter />
    </div>
  );
}
