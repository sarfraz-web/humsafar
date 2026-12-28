"use client";
import { Copy } from "@/components/language";

import { useLanguage } from "./language";
import { useEffect, useState } from "react";
import { formatPrice } from "@/lib/search";
import { Button } from "./ui/button";

export function Appearance() {
  const [mode, setMode] = useState("system");
  useEffect(() => {
    if ("serviceWorker" in navigator)
      void navigator.serviceWorker.register("/sw.js").catch(() => {});
    try {
      const saved = localStorage.getItem("hs.theme") || "system";
      document.documentElement.dataset.theme = saved;
      const frame = requestAnimationFrame(() => setMode(saved));
      return () => cancelAnimationFrame(frame);
    } catch {}
  }, []);
  return (
    <label className="flex items-center gap-2 text-sm font-semibold">
      <Copy text={"Theme"} />
      <select
        className="rounded-xl border border-border bg-card p-2"
        value={mode}
        onChange={(e) => {
          const value = e.target.value;
          setMode(value);
          document.documentElement.dataset.theme = value;
          try {
            localStorage.setItem("hs.theme", value);
          } catch {}
        }}
      >
        <option value="system">
          <Copy text={"System"} />
        </option>
        <option value="light">
          <Copy text={"Light"} />
        </option>
        <option value="dark">
          <Copy text={"Dark"} />
        </option>
      </select>
    </label>
  );
}

export function TicketTools({
  text: source,
  expires,
}: {
  text: string;
  expires: string;
}) {
  const { t } = useLanguage();
  const { translate } = useLanguage();
  const text = source
    .split("\n")
    .map((line, i) => {
      if (i === 1) return line.replace(" to ", " " + translate("to") + " ");
      for (const part of ["Pickup", "Drop-off", "Arrival"])
        if (line.startsWith(part + ": "))
          return translate(part) + line.slice(part.length);
      return line;
    })
    .join("\n");
  const [status, setStatus] = useState("");
  async function share() {
    try {
      if (navigator.share)
        await navigator.share({ title: "HumSafar trip", text });
      else {
        await navigator.clipboard.writeText(text);
        setStatus("Itinerary copied. Share it with a trusted contact.");
      }
    } catch (e) {
      if (!(e instanceof Error && e.name === "AbortError")) setStatus(text);
    }
  }
  return (
    <details className="rounded-xl bg-muted p-3 text-sm">
      <summary className="cursor-pointer font-semibold">
        {t("Share, safety and offline access")}
      </summary>
      <div className="mt-3 grid gap-2">
        <Button variant="outline" onClick={share}>
          <Copy text={"Share with a trusted contact"} />
        </Button>
        <p>
          <Copy
            text={
              "Anyone using this browser can view the saved route and pickup details until the scheduled arrival."
            }
          />
        </p>
        <Button
          variant="outline"
          onClick={async () => {
            try {
              if (
                !("serviceWorker" in navigator) ||
                !(await navigator.serviceWorker.getRegistration())
              )
                throw Error();
              localStorage.setItem(
                "hs.itinerary",
                JSON.stringify({ text, expires: Date.parse(expires) }),
              );
              setStatus(
                "Itinerary saved on this device. This replaces the previous trip.",
              );
            } catch {
              setStatus(
                "Offline storage unavailable. Use a secure browser with storage enabled.",
              );
            }
          }}
        >
          {t("Save offline")}
        </Button>
        <a className="underline" href="/offline.html">
          {t("View or remove offline copy")}
        </a>
        <a className="font-bold text-red-700 underline" href="tel:112">
          {t("Emergency dialler (112)")}
        </a>
        {status && (
          <p role="status" className="whitespace-pre-line wrap-anywhere">
            <Copy text={status} />
          </p>
        )}
      </div>
    </details>
  );
}

export function Invoice({
  id,
  route,
  state,
  paid,
  discount,
  fee,
}: {
  id: string;
  route: string;
  state: string;
  paid: number;
  discount: number;
  fee: number;
}) {
  const { t, translate } = useLanguage();
  const [preview, setPreview] = useState("");
  return (
    <div>
      <Button
        variant="outline"
        onClick={() => {
          const content = [
            translate("HumSafar / Sandbox invoice"),
            id,
            route,
            translate("Fare ") + formatPrice(paid + discount),
            translate("Discount ") + formatPrice(discount),
            translate("Paid ") + formatPrice(paid),
            translate("Fee ") + formatPrice(fee),
            state === "confirmed"
              ? translate("Confirmed")
              : state === "refunded"
                ? translate("Refund ") + formatPrice(paid - fee)
                : translate("Refund pending"),
            translate("Synthetic record only. No funds moved."),
          ].join("\n");
          setPreview(content);
          const element = document.createElement("a");
          element.download = "HumSafar-invoice-" + id + ".txt";
          element.href = URL.createObjectURL(
            new Blob([content], { type: "text/plain;charset=utf-8" }),
          );
          element.click();
          setTimeout(() => URL.revokeObjectURL(element.href), 3000);
        }}
      >
        {t("Download sandbox invoice")}
      </Button>
      {preview && (
        <p className="mt-2 whitespace-pre-line wrap-anywhere text-sm select-all">
          {preview}
        </p>
      )}
    </div>
  );
}
