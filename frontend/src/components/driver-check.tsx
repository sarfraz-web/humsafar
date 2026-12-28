"use client";
import { Copy } from "@/components/language";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ApiError, post } from "@/lib/mutate";
import { formatDate, formatTime } from "@/lib/search";

export type Identity = {
  mode: "manual" | "local" | "hyperverge_test";
  state: "new" | "pending" | "review" | "expired" | "declined" | "approved";
  reference?: string;
  expires?: string;
};

export function DriverCheck({ identity }: { identity: Identity }) {
  const router = useRouter();
  const [refreshing, transition] = useTransition();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [link, setLink] = useState<{ url: string; reference: string }>();
  const waiting = identity.state === "pending" || identity.state === "review";
  const available =
    link &&
    (identity.state === "new" ||
      (identity.state === "pending" && identity.reference === link.reference));
  function refresh() {
    transition(() => router.refresh());
  }
  async function start() {
    setBusy(true);
    setError("");
    try {
      const result = await post<{ url: string; reference: string }>(
        "me/verifications",
      );
      setLink(result);
      refresh();
    } catch (e) {
      setError(
        e instanceof ApiError ? e.message : "Unable to start. Try again.",
      );
      refresh();
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="grid gap-3 text-sm">
      <p className="font-semibold">
        <Copy text={"HyperVerge test workflow"} />
      </p>
      <p>
        <Copy
          text={
            "Use synthetic test data only. Never submit real documents, selfies or account details."
          }
        />
      </p>
      <div
        className="grid gap-1 rounded-xl bg-muted p-3 empty:hidden"
        role="status"
      >
        {identity.state === "declined" && (
          <Copy text="Check declined. You can start again." />
        )}
        {identity.state === "expired" && (
          <Copy text="Check expired. Start a new check." />
        )}
        {identity.state === "review" && <Copy text="Awaiting review." />}
        {identity.state === "pending" && (
          <Copy
            text={
              available
                ? "Keep this page open while you finish the check."
                : "Continue in your HyperVerge tab. If you closed it, start a new check after this one expires."
            }
          />
        )}
        {waiting && identity.expires && (
          <p>
            <Copy text={"Expires"} /> {formatDate(identity.expires)}{" "}
            <Copy text={"at"} /> {formatTime(identity.expires)} IST
          </p>
        )}
        {waiting && (
          <p className="break-all">
            <Copy text={"Test reference"} /> <code>{identity.reference}</code>
          </p>
        )}
      </div>
      {link && available ? (
        <a
          className="font-semibold underline"
          href={link.url}
          target="_blank"
          rel="noopener noreferrer"
        >
          <Copy text={"Open HyperVerge in a new tab"} />
        </a>
      ) : (
        !waiting && (
          <Button disabled={busy || refreshing} onClick={start}>
            <Copy text={busy ? "Starting…" : "Start HyperVerge test"} />
          </Button>
        )
      )}
      {waiting && (
        <Button variant="outline" disabled={refreshing} onClick={refresh}>
          <Copy text={refreshing ? "Checking..." : "Refresh status"} />
        </Button>
      )}
      {error && !waiting && (
        <p role="alert">
          <Copy text={error} />
        </p>
      )}
    </div>
  );
}
