"use client";
import { openDialog, closeDialog } from "./dialog-motion";
import { Copy, useLanguage } from "@/components/language";

import { CityPicker } from "./city-picker";
import { RoadMap } from "./road-map";
import { decodeRoute, hubs, closest } from "@/lib/geo";
import { holdTime } from "@/lib/trip-status";
import { Timer } from "lucide-react";
import type { Vehicle } from "@/components/member-tools";
import { useRouter } from "next/navigation";
import {
  useId,
  useTransition,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { Button } from "@/components/ui/button";
import type { Leg, CityOption } from "@/lib/api-types";
import { ApiError, post } from "@/lib/mutate";
import { formatPrice } from "@/lib/search";

export function RefreshTrips({ revision }: { revision: string }) {
  const router = useRouter();
  useEffect(() => {
    let source: EventSource | undefined;
    let connected = false;
    function watch() {
      source?.close();
      connected = false;
      if (document.hidden || !("EventSource" in window)) return;
      source = new EventSource("/api/v1/me/events");
      source.onmessage = (event) => {
        connected = true;
        if (event.data !== revision) router.refresh();
      };
      source.addEventListener("expired", () => {
        source?.close();
        router.refresh();
      });
      source.onerror = () => {
        connected = false;
      };
    }
    watch();
    const timer = window.setInterval(() => {
      if (!document.hidden && !connected) router.refresh();
    }, 15000);
    const reconcile = window.setInterval(() => {
      if (!document.hidden && connected) router.refresh();
    }, 60000);
    function visible() {
      watch();
      if (!document.hidden) router.refresh();
    }
    document.addEventListener("visibilitychange", visible);
    return () => {
      source?.close();
      window.clearInterval(timer);
      window.clearInterval(reconcile);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [router, revision]);
  return null;
}

type Order = {
  order_id?: string;
  key?: string;
  mode: "local_sandbox" | "razorpay_test";
  state: string;
  total: { amount_minor: number; currency: string };
};
type Receipt = {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
};
type Checkout = new (options: object) => { open(): void };

async function pay(
  order: Order,
  complete: (value: Receipt) => void,
  dismiss: () => void,
) {
  if (order.mode !== "razorpay_test" || !order.key?.startsWith("rzp_test_"))
    throw new Error("Test checkout only.");
  const browser = window as Window & { Razorpay?: Checkout };
  if (!browser.Razorpay) {
    await new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => resolve();
      script.onerror = () => reject(new Error("Checkout could not load."));
      document.head.append(script);
    });
  }
  if (!browser.Razorpay) throw new Error("Checkout unavailable.");
  new browser.Razorpay({
    key: order.key,
    order_id: order.order_id,
    name: "HumSafar",
    amount: order.total.amount_minor,
    currency: order.total.currency,
    description: "Test payment only",
    handler: ({
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    }: Receipt) =>
      complete({ razorpay_order_id, razorpay_payment_id, razorpay_signature }),
    modal: { ondismiss: dismiss },
  }).open();
}

function useSubmit() {
  const [refreshing, transition] = useTransition();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run(work: () => Promise<void>, destination?: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await work();
      transition(() => {
        if (destination) router.push(destination);
        router.refresh();
      });
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        const ride = window.location.pathname.match(
          /^\/rides\/([a-f0-9]{32})$/,
        );
        router.push(ride ? "/login?ride=" + ride[1] : "/login");
      } else {
        setError(e instanceof Error ? e.message : "Please try again.");
      }
    } finally {
      setBusy(false);
    }
  }
  const message = error && (
    <p className="text-sm text-red-800" role="alert">
      <Copy text={error} />
    </p>
  );
  return { busy: busy || refreshing, run, message, router };
}

export function DrivingEstimate({ id }: { id: string }) {
  const { busy, run, message } = useSubmit();
  const [result, setResult] = useState("");
  const [shape, setShape] = useState("");
  return (
    <div className="mt-4 grid gap-2">
      <Button
        disabled={busy}
        variant="outline"
        onClick={() =>
          void run(async () => {
            const estimate = await post<{
              meters: number;
              seconds: number;
              polyline?: string;
            }>("rides/" + id + "/estimate");
            setShape(estimate.polyline || "");
            const minutes = Math.round(estimate.seconds / 60);
            setResult(
              (estimate.meters / 1000).toFixed(1) +
                " km, " +
                Math.floor(minutes / 60) +
                " h " +
                (minutes % 60) +
                " min",
            );
          })
        }
      >
        <Copy text={"Estimate with Google Maps"} />
      </Button>
      {shape && <RoadMap line={decodeRoute(shape)} />}
      {result && (
        <p role="status">
          <Copy text={"Google Maps driving estimate ·"} />{" "}
          <Copy text={result} />
        </p>
      )}
      {message}
    </div>
  );
}

export function PaymentStatus({ id }: { id: string }) {
  const { busy, run, message } = useSubmit();
  const [result, setResult] = useState("");

  return (
    <div className="grid gap-2">
      <Button
        variant="outline"
        disabled={busy}
        onClick={() =>
          void run(async () => {
            const status = await post<{ state: string }>(
              "bookings/" + id + "/payment-status",
            );
            setResult(
              status.state === "held"
                ? "No captured payment yet."
                : status.state.replace("_", " "),
            );
          })
        }
      >
        <Copy text={"Check test payment"} />
      </Button>
      {result && (
        <p role="status">
          <Copy text={result} />
        </p>
      )}
      {message}
    </div>
  );
}

export function CheckoutButton({
  expires,
  id,
  mode,
}: {
  id: string;
  mode: Order["mode"];
  expires: string;
}) {
  const router = useRouter();
  const { translate } = useLanguage();
  const [remaining, setRemaining] = useState<string | null | undefined>(
    undefined,
  );
  useEffect(() => {
    function update() {
      const value = holdTime(expires, Date.now());
      setRemaining(value);
      if (value === null) {
        clearInterval(interval);
        router.refresh();
      }
    }
    const interval = window.setInterval(update, 1000);
    update();
    return () => clearInterval(interval);
  }, [expires, router]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [order, setOrder] = useState<Order | null>(null);
  const path = "bookings/" + id;
  async function finish(result: Receipt | { outcome: "success" | "declined" }) {
    setBusy(true);
    setError("");
    try {
      const booking = await post<{ state: string }>(
        path + "/payment-result",
        result,
      );
      if (booking.state !== "confirmed")
        setError("Payment needs review. Check your trip before retrying.");
      setOrder(null);
      router.refresh();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Payment could not be verified.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function start() {
    setBusy(true);
    setError("");
    try {
      const current = await post<Order>(path + "/payment-order");
      if (current.state === "confirmed") {
        router.refresh();
        setBusy(false);
        return;
      }
      if (current.mode === "local_sandbox") {
        setOrder(current);
        setBusy(false);
        return;
      }
      await pay(
        current,
        (value) => void finish(value),
        () => {
          setBusy(false);
          router.refresh();
        },
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Checkout unavailable.");
      setBusy(false);
    }
  }
  if (remaining === null)
    return (
      <p role="status" className="text-sm font-semibold">
        <Copy text={"Seat hold ended. Checking booking status..."} />
      </p>
    );
  return (
    <div className="grid gap-3">
      <div className="flex items-center gap-2 text-sm font-medium">
        <Timer size={16} aria-hidden />
        <Copy text={"Time to pay"} />
        <span
          className="ml-auto rounded-lg bg-muted px-3 py-1 text-lg font-semibold tabular-nums"
          role="timer"
          aria-label={translate("Time remaining")}
        >
          {remaining ?? "--:--"}
        </span>
      </div>
      {order ? (
        <fieldset
          className="grid gap-2 rounded-xl bg-muted p-4"
          disabled={busy}
        >
          <legend className="font-bold">
            <Copy text={"Local sandbox ·"} />{" "}
            {formatPrice(order.total.amount_minor)}
          </legend>
          <p className="text-sm">
            <Copy
              text={"Choose a test payment result. No card details needed."}
            />
          </p>
          <Button onClick={() => void finish({ outcome: "success" })}>
            <Copy text={"Simulate success"} />
          </Button>
          <Button
            variant="outline"
            onClick={() => void finish({ outcome: "declined" })}
          >
            <Copy text={"Simulate decline"} />
          </Button>
          <button
            onClick={() => {
              setOrder(null);
              setError("");
            }}
          >
            <Copy text={"Close checkout"} />
          </button>
        </fieldset>
      ) : (
        <Button size="lg" disabled={busy} onClick={() => void start()}>
          <Copy
            text={
              busy
                ? "Processing…"
                : mode === "razorpay_test"
                  ? "Pay with Razorpay · Test Mode"
                  : "Open sandbox checkout"
            }
          />
        </Button>
      )}
      {mode === "razorpay_test" && (
        <p className="text-sm">
          <Copy
            text={"Use only Razorpay test instruments and fictional details."}
          />
        </p>
      )}
      {error && (
        <span role="alert" className="text-sm text-red-800">
          <Copy text={error} />
        </span>
      )}
    </div>
  );
}

export function Action({
  path,
  label,
  destination,
  expectedFee,
  confirm,
}: {
  path: string;
  label: string;
  destination?: string;
  expectedFee?: number;
  confirm?: string;
}) {
  const { busy, run, message } = useSubmit();
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const description = useId();
  function submit() {
    closeDialog(dialog.current);
    void run(async () => {
      await post(
        path,
        expectedFee === undefined ? {} : { expected_fee: expectedFee },
      );
    }, destination);
  }
  return (
    <div className="grid gap-2">
      <Button
        disabled={busy}
        variant={confirm || destination ? "outline" : "default"}
        aria-haspopup={confirm ? "dialog" : undefined}
        onClick={() => (confirm ? openDialog(dialog.current) : submit())}
      >
        <Copy text={busy ? "Please wait..." : label} />
      </Button>
      {confirm && (
        <dialog
          onCancel={(event) => {
            event.preventDefault();
            closeDialog(event.currentTarget);
          }}
          ref={dialog}
          aria-labelledby={title}
          aria-describedby={description}
          className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-3xl border border-border bg-card p-6 text-foreground shadow-xl backdrop:bg-black/50 backdrop:backdrop-blur-sm"
        >
          <h2 className="text-xl font-bold" id={title}>
            <Copy text={label} />?
          </h2>
          <p
            id={description}
            className="my-4 text-sm leading-relaxed text-muted-foreground"
          >
            <Copy text={confirm} />
          </p>
          <div className="grid gap-2">
            <Button onClick={() => closeDialog(dialog.current)}>
              <Copy
                text={label === "Withdraw ride" ? "Keep ride" : "Keep booking"}
              />
            </Button>
            <Button
              variant="outline"
              className="text-red-700"
              disabled={busy}
              onClick={submit}
            >
              <Copy text={"Confirm"} />{" "}
              <Copy
                text={label === "Withdraw ride" ? "withdrawal" : "cancellation"}
              />
            </Button>
          </div>
        </dialog>
      )}
      {message}
    </div>
  );
}

const field =
  "mt-1.5 h-12 min-w-0 w-full rounded-lg border border-transparent bg-muted px-3 text-base font-normal focus:border-foreground";

export function CopyRide({ id }: { id: string }) {
  const [feedback, setFeedback] = useState("");
  return (
    <div className="grid min-w-0 gap-2">
      <Button
        variant="outline"
        onClick={async () => {
          const leg = new URLSearchParams(window.location.search).get("leg");
          const url =
            window.location.origin +
            "/rides/" +
            id +
            (leg && /^[0-3]-[1-4]$/.test(leg) ? "?leg=" + leg : "");
          try {
            await navigator.clipboard.writeText(url);
            setFeedback("Ride link copied.");
          } catch {
            setFeedback(url);
          }
        }}
      >
        <Copy text={"Copy ride link"} />
      </Button>
      {feedback && (
        <p role="status" className="break-all text-sm select-all">
          <Copy text={feedback} />
        </p>
      )}
    </div>
  );
}

export function Reserve({
  stops,
  offers,
  selected,
  id,
  options,
  approval,
}: {
  id: string;
  selected?: string;
  options: Leg[];
  stops: string[];
  offers?: boolean;
  approval?: boolean;
}) {
  const { busy, run, message } = useSubmit();
  const [index, setIndex] = useState(() => {
    const match = options.findIndex((o) => o.first + "-" + o.last === selected);
    if (match >= 0) return match;
    const last = Math.max(...options.map((o) => o.last));
    return Math.max(
      0,
      options.findIndex((o) => o.first === 0 && o.last === last),
    );
  });
  const [promo, setPromo] = useState("");
  const leg = options[index] ?? options[0];
  const [picked, setPicked] = useState<number[] | null>(null);
  const { translate } = useLanguage();
  const key = useRef("");
  if (!leg)
    return (
      <p>
        <Copy text={"Ride unavailable"} />
      </p>
    );
  const numbers =
    picked?.filter((n) => leg.available.includes(n)) ??
    leg.available.slice(0, 1);
  return (
    <div className="mt-4 grid min-w-0 gap-5">
      <div
        className="flex flex-wrap items-center justify-between gap-2"
        aria-live="polite"
      >
        <p>
          <strong className="text-3xl tracking-tight">
            {formatPrice(leg.price)}
          </strong>{" "}
          <span className="text-sm text-muted-foreground">
            <Copy text="per seat" />
          </span>
        </p>
        <span className="rounded-full bg-muted px-3 py-1.5 text-xs font-medium">
          {leg.available.length}{" "}
          <Copy text={leg.available.length === 1 ? "seat" : "seats"} />{" "}
          <Copy text="available" />
        </span>
      </div>
      {options.length > 1 && (
        <label>
          <Copy text={"Pickup and drop-off"} />
          <select
            className={field}
            value={options.indexOf(leg)}
            disabled={busy}
            onChange={(e) => {
              setIndex(Number(e.target.value));
              setPicked(null);
              const choice = options[Number(e.target.value)];
              const url = new URL(window.location.href);
              url.searchParams.set("leg", choice.first + "-" + choice.last);
              window.history.replaceState(null, "", url);
              key.current = "";
            }}
          >
            {options.map((o, i) => (
              <option key={i} value={i}>
                {stops[o.first] ?? o.origin} <Copy text={"to"} />{" "}
                {stops[o.last] ?? o.destination} - {formatPrice(o.price)}
              </option>
            ))}
          </select>
        </label>
      )}
      {!leg.available.length ? (
        <p>
          <Copy text={"Sold out for these stops"} />
        </p>
      ) : (
        <>
          <fieldset>
            <legend className="mb-2 text-sm font-bold">
              <Copy text={"Choose seats"} />
            </legend>
            <div className="grid grid-cols-4 gap-2">
              {leg.available.map((n) => (
                <Button
                  key={n}
                  className="h-12 min-w-0 px-1 text-base"
                  disabled={busy}
                  aria-label={translate("Seat") + " " + n}
                  aria-pressed={numbers.includes(n)}
                  variant={numbers.includes(n) ? "default" : "outline"}
                  onClick={() => {
                    key.current = "";
                    setPicked(
                      numbers.includes(n)
                        ? numbers.filter((v) => v !== n)
                        : [...numbers, n],
                    );
                  }}
                >
                  {n}
                </Button>
              ))}
            </div>
          </fieldset>
          {offers && (
            <label className="text-sm">
              <Copy text={"Promo or referral code"} />
              <input
                className={field}
                maxLength={12}
                value={promo}
                disabled={busy}
                onChange={(e) => {
                  key.current = "";
                  setPromo(e.target.value.toUpperCase());
                }}
              />
            </label>
          )}
          <div
            className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4 text-sm"
            aria-live="polite"
          >
            <span>
              {numbers.length} × {formatPrice(leg.price)}
            </span>
            <strong className="text-xl">
              {formatPrice(leg.price * numbers.length)}
            </strong>
            {promo.trim() && (
              <p className="w-full text-xs text-muted-foreground">
                <Copy text="Discounts are checked when you reserve." />
              </p>
            )}
          </div>
          <Button
            size="lg"
            disabled={busy || !numbers.length}
            onClick={() =>
              void run(async () => {
                key.current ||= crypto.randomUUID();
                await post(
                  "rides/" + id + "/bookings",
                  {
                    seats: numbers.length,
                    numbers,
                    first_leg: leg.first,
                    promo: promo.trim(),
                    expected_price: leg.price,
                    last_leg: leg.last,
                  },
                  key.current,
                );
              }, "/dashboard/passenger")
            }
          >
            <Copy
              text={
                busy
                  ? "Saving..."
                  : !numbers.length
                    ? "Choose at least one seat"
                    : (approval ? "Request for " : "Reserve for ") +
                      formatPrice(leg.price * numbers.length)
              }
            />
          </Button>
          <p className="text-sm text-muted-foreground">
            <Copy
              text={
                approval ? "The driver has up to 30 minutes to approve. " : ""
              }
            />
            <Copy
              text={
                "Pay within 10 minutes of acceptance and before the driver departs."
              }
            />
          </p>
        </>
      )}
      {message}
    </div>
  );
}
function MeetingPoint({
  name,
  cities,
}: {
  name: string;
  cities: CityOption[];
}) {
  const [selected, setCity] = useState<CityOption>();
  const city = selected?.id ?? "";
  const [point, setPoint] = useState("");
  const { translate } = useLanguage();
  return (
    <>
      <div>
        <Copy text="City" />
        <CityPicker
          name={name}
          label={translate("City")}
          cities={cities}
          className={field}
          onPick={(item) => {
            setCity(item);
            setPoint("");
          }}
        />
      </div>
      <label>
        <Copy text={"Public meeting point"} />
        <input
          list={name + "-places"}
          name={name + "_point"}
          value={point}
          onChange={(e) => setPoint(e.target.value)}
          maxLength={80}
          required
          className={field}
        />
      </label>
      {selected && (
        <div className="flex flex-wrap items-center gap-3 text-primary-strong">
          <datalist id={name + "-places"}>
            {hubs[city]?.map(([place]) => (
              <option key={place} value={place} />
            ))}
          </datalist>
          {hubs[city] && <NearbyHub city={city} pick={setPoint} />}
          {selected.meeting_point && (
            <>
              <button
                type="button"
                onClick={() => setPoint(selected.meeting_point)}
              >
                <Copy text={"Use"} /> {selected.meeting_point}
              </button>
            </>
          )}
          <a
            className="underline"
            target="_blank"
            rel="noreferrer"
            href={
              "https://www.google.com/maps/search/?api=1&query=" +
              encodeURIComponent(
                (point || selected.meeting_point) +
                  ", " +
                  selected.name +
                  ", India",
              )
            }
          >
            <Copy text={"View on map"} />
          </a>
        </div>
      )}
    </>
  );
}

function NearbyHub({
  city,
  pick,
}: {
  city: string;
  pick: (s: string) => void;
}) {
  const [status, set] = useState("");
  return (
    <div>
      <button
        type="button"
        className="underline"
        onClick={() => {
          if (!navigator.geolocation) {
            set("Location unavailable.");
            return;
          }
          set("Locating...");
          navigator.geolocation.getCurrentPosition(
            ({ coords }) => {
              const hub = closest(coords.latitude, coords.longitude, city)[0];
              if (hub) {
                pick(hub.name);
                set(hub.d.toFixed(1) + " km");
              } else set("No supported city within 80 km.");
            },
            () => set("Location unavailable."),
            { enableHighAccuracy: true, timeout: 9000 },
          );
        }}
      >
        <Copy text={"Suggest nearest landmark"} />
      </button>{" "}
      <span role="status">
        <Copy text={status} />
      </span>
    </div>
  );
}

export function Publish({
  vehicles,
  cities,
}: {
  vehicles: Vehicle[];
  cities: CityOption[];
}) {
  const { busy, run, message, router } = useSubmit();
  const [via, setVia] = useState(0);
  const { translate } = useLanguage();
  const [vehicle, setVehicle] = useState("");
  const selected = vehicles.find((v) => v.id === vehicle);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const value = (name: string) => String(data.get(name) ?? "").trim();
    const stop = (name: string) => ({
      city_id: value(name),
      meeting_point: value(name + "_point"),
      timestamp: value(name + "_time") + ":00+05:30",
    });
    void run(async () => {
      if (
        [
          "origin",
          "destination",
          ...Array.from({ length: via }, (_, i) => "via" + i),
        ].some((key) => !value(key))
      )
        throw new Error("Choose a city");
      const ride = await post<{ id: string }>("rides", {
        origin: stop("origin"),
        via: Array.from({ length: via }, (_, i) => stop("via" + i)),
        destination: stop("destination"),
        model: value("model"),
        color: value("color"),
        luggage: value("luggage"),
        note: value("note"),
        price_minor: Math.round(Number(value("price")) * 100),
        total_seats: Number(value("seats")),
        approval: data.has("approval"),
        verified_only: data.has("verified_only"),
        preferences: data.getAll("preferences"),
        repeat_weeks: Number(value("repeat_weeks")),
      });
      form.reset();
      router.push("/rides/" + ride.id);
    });
  }
  return (
    <form
      className="hs-publish grid gap-4 text-sm font-medium"
      onSubmit={submit}
    >
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={via >= 3}
          onClick={() => setVia((v) => v + 1)}
        >
          <Copy text={"Add stop"} />
        </Button>
        {via > 0 && (
          <Button
            type="button"
            variant="ghost"
            onClick={() => setVia((v) => v - 1)}
          >
            <Copy text={"Remove last stop"} />
          </Button>
        )}
      </div>
      {[
        "origin",
        ...Array.from({ length: via }, (_, i) => "via" + i),
        "destination",
      ].map((name, i) => (
        <fieldset
          key={name}
          className="grid min-w-0 gap-3 border-b border-border pb-4"
        >
          <legend className="mb-2 text-base font-bold">
            <Copy
              text={
                name === "origin"
                  ? "Departure"
                  : name === "destination"
                    ? "Arrival"
                    : "Stop " + i
              }
            />
          </legend>
          <MeetingPoint cities={cities} name={name} />
          <label>
            <Copy text={"Date and time (IST)"} />
            <input
              name={name + "_time"}
              type="datetime-local"
              required
              className={field}
            />
          </label>
        </fieldset>
      ))}
      <div className="grid grid-cols-2 gap-3">
        <label>
          <Copy text={"Seats"} />
          <input
            name="seats"
            type="number"
            min={1}
            max={4}
            required
            className={field}
          />
        </label>
        <label>
          <Copy text={"Fare per seat (₹)"} />
          <input
            name="price"
            type="number"
            min={1}
            max={10000}
            step="0.01"
            required
            className={field}
          />
        </label>
      </div>
      {vehicles.length > 0 && (
        <label>
          <Copy text={"Saved vehicle"} />
          <select
            className={field}
            aria-label={translate("Saved vehicle")}
            value={vehicle}
            onChange={(e) => setVehicle(e.target.value)}
          >
            <option value="">
              <Copy text={"Enter manually"} />
            </option>
            {vehicles.map((v) => (
              <option value={v.id} key={v.id}>
                {v.color} {v.model}
              </option>
            ))}
          </select>
        </label>
      )}
      {Object.entries({
        model: "Vehicle model",
        color: "Colour",
        luggage: "Luggage allowance",
        note: "Note (optional)",
      }).map(([name, label]) => (
        <label key={name + vehicle}>
          <Copy text={label} />
          <input
            name={name}
            defaultValue={
              selected && name !== "note" ? selected[name as keyof Vehicle] : ""
            }
            required={name !== "note"}
            maxLength={name === "note" ? 300 : 80}
            className={field}
          />
        </label>
      ))}
      {message}
      <details className="rounded-xl bg-muted p-3">
        <summary className="cursor-pointer">
          <Copy text={"Booking rules and preferences"} />
        </summary>
        <div className="mt-3 grid gap-3">
          <label>
            <input type="checkbox" name="approval" />{" "}
            <Copy text={"Approve requests before payment"} />
          </label>
          <label>
            <input type="checkbox" name="verified_only" />{" "}
            <Copy text={"Only passengers with verified mobile numbers"} />
          </label>
          <label>
            <Copy text={"Repeat weekly"} />
            <select className={field} name="repeat_weeks">
              {[0, 1, 2, 3, 4].map((n) => (
                <option value={n} key={n}>
                  {n ? (
                    <>
                      <Copy text="Add" /> {n} <Copy text="weekly rides" />
                    </>
                  ) : (
                    <Copy text="Once only" />
                  )}
                </option>
              ))}
            </select>
          </label>
          {["smoke-free", "music", "quiet", "pets", "small bags"].map(
            (pref) => (
              <label className="capitalize" key={pref}>
                <input type="checkbox" name="preferences" value={pref} /> {pref}
              </label>
            ),
          )}
        </div>
      </details>
      <Button disabled={busy}>
        <Copy text={busy ? "Publishing…" : "Publish ride"} />
      </Button>
    </form>
  );
}
