"use client";
import { Copy, useLanguage } from "@/components/language";

import { useEffect, useRef, useState } from "react";
import { post } from "@/lib/mutate";
import { Button } from "./ui/button";

function enabled() {
  try {
    return (
      "Notification" in window &&
      Notification.permission === "granted" &&
      sessionStorage.getItem("hs.alerts") === "on"
    );
  } catch {
    return false;
  }
}

export function TripAlerts({ unread }: { unread: number }) {
  const last = useRef(unread);
  const body = useLanguage().translate("New trip activity. Open your inbox.");
  useEffect(() => {
    const rise = unread > last.current;
    last.current = unread;
    if (rise && enabled() && "serviceWorker" in navigator) {
      void navigator.serviceWorker
        .getRegistration()
        .then((reg) =>
          reg?.showNotification("HumSafar", {
            body,
            tag: "humsafar-alerts",
            icon: "/icons/route-192.png",
          }),
        )
        .catch(() => {});
    }
  }, [unread, body]);
  return null;
}

export function AlertSettings() {
  const [state, setState] = useState(false);
  const [status, report] = useState("");
  useEffect(() => {
    const frame = requestAnimationFrame(() => setState(enabled()));
    return () => cancelAnimationFrame(frame);
  }, []);
  async function toggle() {
    try {
      if (state) {
        sessionStorage.removeItem("hs.alerts");
        setState(false);
        report("Alerts off.");
        return;
      }
      if (!("Notification" in window) || !("serviceWorker" in navigator)) {
        report("Device alerts unavailable. Check your inbox for updates.");
        return;
      }
      if ((await Notification.requestPermission()) !== "granted") {
        report("Notifications blocked. Check your browser settings.");
        return;
      }
      const registration = await navigator.serviceWorker.getRegistration();
      if (!registration?.active) throw Error();
      await registration.showNotification("HumSafar", {
        body: "Trip alerts enabled for this tab.",
        tag: "humsafar-alerts",
      });
      sessionStorage.setItem("hs.alerts", "on");
      setState(true);
      report("Alerts work while this tab is open on your dashboard or inbox.");
    } catch {
      report("Alerts unavailable. Check browser permissions and try again.");
    }
  }
  return (
    <div>
      <Button variant="outline" onClick={toggle}>
        <Copy text={state ? "Turn off tab alerts" : "Enable tab alerts"} />
      </Button>
      {status && (
        <p className="mt-1 text-sm" role="status">
          <Copy text={status} />
        </p>
      )}
    </div>
  );
}

export function BackgroundAlerts() {
  const [active, setActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, report] = useState("");
  const [key, setKey] = useState("");
  useEffect(() => {
    let live = true;
    async function check() {
      if (!(
        "serviceWorker" in navigator &&
        "PushManager" in window &&
        "Notification" in window
      ))
        return;
      const reg = await navigator.serviceWorker.ready;
      const current = await reg.pushManager.getSubscription();
      const result = await post<{ key: string | null; active: boolean }>(
        "me/push",
        { action: "status", endpoint: current?.endpoint || "" },
      );
      if (live) {
        setKey(result.key || "");
        setActive(result.active);
      }
    }
    void check().catch(() => {
      if (live) report("Could not check notification permissions.");
    });
    return () => {
      live = false;
    };
  }, []);
  async function toggle() {
    setBusy(true);
    try {
      const optIn = !active;
      if (optIn && (await Notification.requestPermission()) !== "granted") {
        report("Notifications blocked. Check browser permissions.");
        return;
      }
      const registration = await navigator.serviceWorker.ready;
      const old = await registration.pushManager.getSubscription();
      if (!optIn) {
        await post("me/push", { action: "unsubscribe" });
        setActive(false);
        await old?.unsubscribe();
        report("Background alerts disabled.");
        return;
      }
      if (old) await old.unsubscribe();
      const bytes = Uint8Array.from(
        atob(
          key.replaceAll("-", "+").replaceAll("_", "/") +
            "=".repeat((4 - (key.length % 4)) % 4),
        ),
        (c) => c.charCodeAt(0),
      );
      const sub = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: bytes,
      });
      try {
        await post("me/push", { action: "subscribe", endpoint: sub.endpoint });
      } catch (err) {
        await sub.unsubscribe();
        throw err;
      }
      setActive(true);
      report("Alerts enabled for this device until sign-out.");
    } catch {
      report(
        "Could not update push notifications. Check the network and browser permissions.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="grid justify-items-start gap-1">
      {(key || active) && (
        <Button variant="outline" disabled={busy} onClick={toggle}>
          <Copy
            text={
              active ? "Disable background alerts" : "Enable background alerts"
            }
          />
        </Button>
      )}
      {message && (
        <p role="status" className="text-sm">
          <Copy text={message} />
        </p>
      )}
    </div>
  );
}
