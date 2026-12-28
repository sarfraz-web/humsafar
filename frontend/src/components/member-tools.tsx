"use client";
import { Copy } from "@/components/language";

import {
  useRef,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { post } from "@/lib/mutate";
import { formatDate, formatTime, formatPrice } from "@/lib/search";
import { Car, Mountain, Sun, Leaf } from "lucide-react";

export type Vehicle = {
  id: string;
  model: string;
  color: string;
  luggage: string;
};
const avatars = { leaf: Leaf, mountain: Mountain, sun: Sun, car: Car };
export type Settings = {
  avatar: keyof typeof avatars;
  discoverable: boolean;
  bio: string;
  vehicles: Vehicle[];
  payment_mode: "local_sandbox" | "razorpay_test";
  delivery: Record<"phone" | "email", "local" | "twilio" | "disabled">;
  mobile_linked: boolean;
  phone_verified: boolean;
  moderator: boolean;
};
type Trip = {
  id: string;
  peer: string;
  route: string;
  departure: string;
  arrival: string;
  pickup: string;
  dropoff: string;
  appealable: boolean;
  decision: string | null;
  report_status: "resolved" | "open" | null;
  amount: number;
  seats: number;
  driving: boolean;
  state: string;
  complete: boolean;
  blocked: boolean;
  mine: boolean;
  rated: boolean;
  typing: boolean;
  messages: { seen: boolean; text: string; mine: boolean; created: string }[];
};
export type Inbox = {
  unread: number;
  revision: string;
  threads: Trip[];
  notices: { body: string; seen: boolean; created: string }[];
};
export type Admin = {
  counts: Record<string, number>;
  reports: {
    id: string;
    reason: string;
    booking_id: string;
    boarding: string;
    escalated: boolean;
    appeal: string | null;
    decision: string | null;
  }[];
  pending: { id: string; amount: number }[];
};
const field =
  "mt-1 w-full rounded-xl border border-border bg-white p-3 text-base";
const box = "rounded-2xl border border-border bg-white p-4";
const title = "cursor-pointer font-bold text-primary-strong";

function Send({
  path,
  label,
  payload = {},
  children,
}: {
  path: string;
  label: string;
  payload?: Record<string, unknown>;
  children?: ReactNode;
}) {
  const router = useRouter();
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    setBusy(true);
    setStatus("");
    try {
      await post(path, {
        ...payload,
        ...data,
        ...(data.score ? { score: Number(data.score) } : {}),
      });
      if (path !== "me/profile") form.reset();
      setStatus(
        payload.action === "report"
          ? "Report submitted."
          : payload.action === "message"
            ? "Sent"
            : path === "me/read"
              ? "Marked as read"
              : "Saved",
      );
      router.refresh();
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="mt-3 grid gap-3" onSubmit={submit}>
      {children}
      <Button disabled={busy} variant={children ? "default" : "outline"}>
        <Copy text={busy ? "Saving…" : label} />
      </Button>
      {status && (
        <span role="status" className="text-sm">
          <Copy text={status} />
        </span>
      )}
    </form>
  );
}

export function Conversation({ trip }: { trip: Trip }) {
  const path = "bookings/" + trip.id + "/interact";
  const active = trip.state === "confirmed";
  const lastTyping = useRef(0);
  const [open, setOpen] = useState(false);
  const latest = trip.messages.at(-1);
  useEffect(() => {
    if (!open || !active || trip.blocked || latest?.mine || !latest?.created)
      return;
    const mark = () => {
      if (!document.hidden) void post(path, { action: "seen" }).catch(() => {});
    };
    mark();
    document.addEventListener("visibilitychange", mark);
    return () => document.removeEventListener("visibilitychange", mark);
  }, [open, active, path, trip.blocked, latest?.created, latest?.mine]);

  const journey =
    trip.route +
    " · " +
    formatDate(trip.departure) +
    " · " +
    formatTime(trip.departure) +
    " IST";
  const itinerary = [
    journey,
    "Pickup at " + trip.pickup,
    "Drop-off at " +
      trip.dropoff +
      " on " +
      formatDate(trip.arrival) +
      " at " +
      formatTime(trip.arrival) +
      " IST",
  ].join("\n");
  const [feedback, setFeedback] = useState("");
  return (
    <details
      onToggle={(e) => setOpen(e.currentTarget.open)}
      className="mt-3 border-t border-border pt-3"
    >
      <summary className={title}>
        {trip.peer} · <span className="capitalize">{journey}</span>
      </summary>
      <p className="my-3 break-all text-sm">
        <Copy text={trip.driving ? "Passenger" : "Driver"} /> · {trip.peer} ·{" "}
        {trip.seats} <Copy text={"seats ·"} /> {formatPrice(trip.amount)} ·{" "}
        {trip.state.replace("_", " ")}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText("HumSafar · " + itinerary);
              setFeedback("Itinerary copied.");
            } catch {
              setFeedback(itinerary);
            }
          }}
        >
          <Copy text={"Copy itinerary"} />
        </Button>
        <Button
          variant="outline"
          onClick={() => {
            const receipt = [
              "HumSafar",
              trip.id,
              itinerary,
              trip.seats + " seats",
              formatPrice(trip.amount),
              trip.state,
            ].join("\n");
            const a = document.createElement("a");
            a.href = URL.createObjectURL(
              new Blob([receipt], { type: "text/plain" }),
            );
            a.download = "HumSafar-" + trip.id + ".txt";
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 1000);
          }}
        >
          <Copy text={"Booking summary"} />
        </Button>
      </div>
      <p className="whitespace-pre-line wrap-anywhere select-all" role="status">
        <Copy text={feedback} />
      </p>
      <ol className="mt-3 grid max-h-60 gap-2 overflow-auto">
        {trip.messages.map((m, i) => (
          <li
            key={i}
            className={`max-w-[90%] rounded-xl p-3 break-words ${m.mine ? "ml-auto bg-muted" : "bg-background"}`}
          >
            <small>
              {m.mine ? <Copy text="You" /> : trip.peer} ·{" "}
              {formatTime(m.created)}{" "}
              {m.mine && m.seen && (
                <>
                  {" "}
                  / <Copy text="Read" />
                </>
              )}
            </small>
            <p>{m.text}</p>
          </li>
        ))}
      </ol>
      {active && !trip.blocked && trip.typing && (
        <p role="status">
          {trip.peer} <Copy text={"is typing..."} />
        </p>
      )}
      {active && !trip.blocked && (
        <Send path={path} payload={{ action: "message" }} label="Send message">
          <label>
            <Copy text={"Message"} />
            <input
              name="text"
              required
              maxLength={500}
              className={field}
              onChange={() => {
                if (Date.now() - lastTyping.current > 3000) {
                  lastTyping.current = Date.now();
                  void post(path, { action: "typing" }).catch(() => {});
                }
              }}
            />
          </label>
        </Send>
      )}
      {active && trip.complete && !trip.rated && (
        <Send path={path} payload={{ action: "rate" }} label="Submit rating">
          <label>
            <Copy text={"Public review (optional)"} />
            <textarea name="text" className={field} maxLength={500} />
          </label>
          <label>
            <Copy text={"Rate your trip"} />
            <select name="score" className={field}>
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {n} / 5
                </option>
              ))}
            </select>
          </label>
        </Send>
      )}
      <details className="mt-3">
        <summary className={title}>
          <Copy text={"Safety and support"} />
        </summary>
        <details className="mt-3">
          <summary className="font-semibold text-red-700">
            <Copy text={"Emergency help"} />
          </summary>
          <p className="py-2">
            <Copy
              text={
                "In an emergency in India, dial 112. This app does not send an alert."
              }
            />
          </p>
        </details>
        <Send
          path={path}
          payload={{ action: trip.mine ? "unblock" : "block" }}
          label={trip.mine ? "Unblock traveller" : "Block traveller"}
        />
        {trip.decision === "uphold" && (
          <p>
            <Copy text={"Missed pickup upheld."} />
          </p>
        )}
        {trip.decision === "correct" && (
          <p>
            <Copy text={"Attendance corrected."} />
          </p>
        )}
        {trip.appealable && (
          <Send
            path={path}
            payload={{ action: "appeal" }}
            label="Appeal decision"
          >
            <label>
              <Copy text={"Reason for review"} />
              <textarea
                name="text"
                className={field}
                maxLength={500}
                required
              />
            </label>
          </Send>
        )}
        {trip.report_status ? (
          <p role="status" className="mt-3">
            <Copy
              text={
                trip.report_status === "resolved"
                  ? "Report resolved."
                  : "Report under review."
              }
            />
          </p>
        ) : (
          <Send
            path={path}
            payload={{ action: "report" }}
            label="Submit report"
          >
            <label>
              <Copy text={"Issue or dispute"} />
              <textarea
                className={field}
                name="text"
                maxLength={500}
                required
              />
            </label>
          </Send>
        )}
      </details>
    </details>
  );
}

export function MemberTools({
  name,
  settings,
  inbox,
  admin,
  demo,
}: {
  name: string;
  settings: Settings;
  inbox: Inbox;
  admin: Admin | null;
  demo: boolean;
}) {
  const Icon = avatars[settings.avatar];
  const unread = inbox.unread;
  return (
    <div className="grid items-start gap-3 sm:grid-cols-2">
      <details className={box}>
        <summary className={title}>
          <Icon className="mr-2 inline size-5" />
          <Copy text={"Profile and vehicles"} />
        </summary>
        <Send path="me/profile" label="Save profile">
          <label>
            <input
              name="discoverable"
              value="true"
              type="checkbox"
              defaultChecked={settings.discoverable}
            />{" "}
            <Copy text={"Show my bio and avatar on ride listings"} />
          </label>
          <label>
            <Copy text={"Display name"} />
            <input
              className={field}
              required
              name="display_name"
              maxLength={60}
              defaultValue={name}
            />
          </label>
          <label>
            <Copy text={"About me"} />
            <textarea
              className={field}
              name="bio"
              maxLength={200}
              defaultValue={settings.bio}
            />
          </label>
          <fieldset>
            <legend>
              <Copy text={"Avatar"} />
            </legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {Object.entries(avatars).map(([key, Symbol]) => (
                <label
                  key={key}
                  className="flex gap-2 rounded-xl border border-border p-2 has-checked:bg-muted"
                >
                  <input
                    type="radio"
                    aria-label={key}
                    name="avatar"
                    value={key}
                    defaultChecked={key === settings.avatar}
                  />
                  <Symbol className="size-5" />
                </label>
              ))}
            </div>
          </fieldset>
        </Send>
        {settings.mobile_linked && (
          <p className="mt-3">
            <Copy text="Phone verified" />
          </p>
        )}
        <h3 className="mt-5 font-bold">
          <Copy text={"Saved vehicles"} />
        </h3>
        {settings.vehicles.map((v) => (
          <div key={v.id} className="mt-3">
            {v.color} {v.model} · {v.luggage}
            <Send
              path={"me/vehicles/" + v.id + "/remove"}
              label="Remove vehicle"
            />
          </div>
        ))}
        <Send path="me/vehicles" label="Save vehicle">
          {Object.entries({
            model: "Vehicle model",
            color: "Colour",
            luggage: "Luggage allowance",
          }).map(([k, label]) => (
            <label key={k}>
              <Copy text={label} />
              <input name={k} className={field} maxLength={80} required />
            </label>
          ))}
        </Send>
      </details>
      <details className={box}>
        <summary className={title}>
          <Copy text={"Trip inbox ·"} /> {unread} <Copy text={"unread"} />
        </summary>
        {inbox.notices.length > 0 && (
          <div className="max-h-48 overflow-y-auto">
            {inbox.notices.map((n, i) => (
              <p
                key={i}
                className={
                  n.seen ? "mt-2 text-sm" : "mt-2 text-sm font-semibold"
                }
              >
                <Copy text={n.body} /> · {formatTime(n.created)}
              </p>
            ))}
          </div>
        )}
        {unread > 0 && <Send path="me/read" label="Mark all read" />}
        {!inbox.threads.length && (
          <p className="mt-3">
            <Copy text={"Confirmed trips appear here."} />
          </p>
        )}
        {inbox.threads.map((t) => (
          <Conversation key={t.id} trip={t} />
        ))}
      </details>
      {admin && (
        <details className={box + " sm:col-span-2"}>
          <summary className={title}>
            <Copy text={"Admin dashboard"} />
          </summary>
          <p className="mt-4">
            {Object.entries(admin.counts)
              .map(([k, v]) => v + " " + k)
              .join(" · ")}
          </p>
          <h3 className="mt-4 font-bold">
            <Copy text={"Reports"} />
          </h3>
          {admin.reports.length === 0 && (
            <p>
              <Copy text={"No open reports."} />
            </p>
          )}
          {admin.reports.map((r) => (
            <article className="mt-3 break-words" key={r.id}>
              {r.booking_id} · {r.reason}
              <a href="/admin" className="block underline">
                <Copy text={"Review in Operations"} />
              </a>
            </article>
          ))}
          {demo &&
            admin.pending.map((p) => (
              <Send
                key={p.id}
                path={"admin/settle/" + p.id}
                label={"Simulate payout · " + formatPrice(p.amount)}
              >
                <span className="break-all">{p.id}</span>
              </Send>
            ))}
        </details>
      )}
    </div>
  );
}
