"use client";
import { Copy, useLanguage } from "@/components/language";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { post } from "@/lib/mutate";
import { Button } from "@/components/ui/button";

export function MemberAction({
  path = "me/library",
  data,
  label,
  confirm,
}: {
  path?: string;
  data: Record<string, string>;
  label: string;
  confirm?: string;
}) {
  const { translate } = useLanguage();
  const [pending, start] = useTransition();
  const [status, setStatus] = useState("");
  const router = useRouter();
  return (
    <div className="grid gap-1">
      <Button
        variant="outline"
        disabled={pending}
        onClick={() => {
          if (confirm && !window.confirm(translate(confirm))) return;
          setStatus("");
          start(async () => {
            try {
              await post(path, data);
              setStatus(
                data.action === "watch"
                  ? "Route saved. Matching rides will appear in your inbox."
                  : "Updated.",
              );
              router.refresh();
            } catch (e) {
              setStatus(e instanceof Error ? e.message : "Unable to update.");
            }
          });
        }}
      >
        <Copy text={pending ? "Saving..." : label} />
      </Button>
      {status && (
        <small role="status">
          <Copy text={status} />
        </small>
      )}
    </div>
  );
}
