"use client";
import { Copy } from "@/components/language";

import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <section className="mx-auto max-w-xl px-6 py-24 text-center">
      <h1 className="mb-5 text-2xl font-bold" role="alert">
        <Copy text={"We couldn’t load this page."} />
      </h1>
      <Button onClick={reset}>
        <Copy text={"Try again"} />
      </Button>
    </section>
  );
}
