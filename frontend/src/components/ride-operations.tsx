"use client";
import { Copy } from "@/components/language";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { BoardingInput } from "./boarding-input";
import { post } from "@/lib/mutate";
import type { RideDetails } from "@/lib/api-types";

const field =
  "mt-1 block w-full min-w-0 rounded-xl border border-border bg-card px-3 py-2 text-base";
export function RideOperations({
  ride,
  past,
  arrived,
}: {
  ride: RideDetails & { cancelled: boolean; total_seats: number };
  past: boolean;
  arrived: boolean;
}) {
  const router = useRouter();
  const [pending, transition] = useTransition();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const disabled = busy || pending;
  async function send(data: object, action = "journey") {
    if (disabled) return;
    setBusy(true);
    setError("");
    setSaved("");
    try {
      await post("rides/" + ride.id + "/" + action, data);
      setSaved(action === "edit" ? "Ride updated." : "Journey updated.");
      transition(() => router.refresh());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Try again.");
    } finally {
      setBusy(false);
    }
  }
  function edit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void send(
      {
        departure: form.get("departure") + ":00+05:30",
        pickup: form.get("pickup"),
        seats: Number(form.get("capacity")),
        price_minor: Math.round(Number(form.get("fare")) * 100),
      },
      "edit",
    );
  }
  if (ride.cancelled) return null;
  const waiting = ride.manifest?.some((p) => p.status === "waiting");
  return (
    <div className="grid gap-3 text-sm">
      {ride.phase === "scheduled" && !past && (
        <details>
          <summary className="cursor-pointer font-semibold text-primary-strong">
            <Copy text={"Edit ride"} />
          </summary>
          <form
            className="mt-3 grid min-w-0 gap-3"
            onSubmit={edit}
            key={
              ride.origin.timestamp +
              ride.origin.meeting_point +
              ride.total_seats +
              ride.price_per_seat.amount_minor
            }
          >
            <label>
              <Copy text={"Departure (IST)"} />
              <input
                className={field}
                name="departure"
                type="datetime-local"
                required
                defaultValue={ride.origin.timestamp.slice(0, 16)}
              />
            </label>
            <label>
              <Copy text={"Pickup point"} />
              <input
                className={field}
                name="pickup"
                maxLength={80}
                required
                defaultValue={ride.origin.meeting_point}
              />
            </label>
            <label>
              <Copy text={"Seats"} />
              <input
                className={field}
                type="number"
                name="capacity"
                min={1}
                max={4}
                required
                defaultValue={ride.total_seats}
              />
            </label>
            <label>
              <Copy text={"New fare per seat (INR)"} />
              <input
                className={field}
                type="number"
                name="fare"
                min={1}
                max={10000}
                step="0.01"
                required
                defaultValue={ride.price_per_seat.amount_minor / 100}
              />
            </label>
            <p className="text-muted-foreground">
              <Copy
                text={
                  "All stops shift by the same time. Paid fares stay unchanged."
                }
              />
            </p>
            <Button disabled={disabled}>
              <Copy text={"Save changes"} />
            </Button>
          </form>
        </details>
      )}
      {ride.phase === "scheduled" && past && (
        <Button disabled={disabled} onClick={() => send({ action: "start" })}>
          <Copy text={"Start ride"} />
        </Button>
      )}
      {ride.manifest?.map((p) => (
        <div key={p.id} className="grid gap-2 rounded-xl bg-muted p-3">
          <p className="font-semibold">
            {p.name} &middot;{" "}
            {p.numbers ? (
              <>
                <Copy text="Seat" /> {p.numbers.split("").join(", ")}
              </>
            ) : (
              <>
                {p.seats} <Copy text="seats" />
              </>
            )}
          </p>
          <p className="capitalize">
            {p.route} &middot;{" "}
            <Copy
              text={
                p.status === "accepted"
                  ? "awaiting payment"
                  : p.status.replace("_", " ")
              }
            />
          </p>
          {p.status === "pending" && (
            <div className="flex gap-2">
              {["Accept", "Reject"].map((label) => (
                <Button
                  variant={label === "Reject" ? "outline" : "default"}
                  key={label}
                  disabled={disabled}
                  onClick={() =>
                    send({ action: label.toLowerCase(), booking_id: p.id })
                  }
                >
                  <Copy text={label} />
                </Button>
              ))}
            </div>
          )}
          {ride.phase === "started" && p.status === "waiting" && (
            <>
              <form
                className="grid gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void send({
                    action: "board",
                    booking_id: p.id,
                    code:
                      new FormData(e.currentTarget).get("code") || undefined,
                  });
                }}
              >
                {p.code_required && <BoardingInput className={field} />}
                <Button disabled={disabled}>
                  <Copy text={"Confirm pickup"} />
                </Button>
              </form>
              <details>
                <summary className="cursor-pointer">
                  <Copy text={"Passenger missing?"} />
                </summary>
                <Button
                  disabled={disabled}
                  variant="outline"
                  onClick={() => send({ action: "absent", booking_id: p.id })}
                >
                  <Copy text={"Mark no-show"} />
                </Button>
              </details>
            </>
          )}
        </div>
      ))}
      {ride.phase === "started" && arrived && !waiting && (
        <Button
          disabled={disabled}
          onClick={() => send({ action: "complete" })}
        >
          <Copy text={"Complete ride"} />
        </Button>
      )}
      {error && (
        <p role="alert" className="text-red-700">
          <Copy text={error} />
        </p>
      )}
      {saved && (
        <p role="status">
          <Copy text={saved} />
        </p>
      )}
    </div>
  );
}
