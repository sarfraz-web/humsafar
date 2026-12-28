import Image from "next/image";
import { Button } from "./ui/button";
import { PublishPanel, TripList } from "./trip-workspace";
import {
  Inbox as Mail,
  UserRound,
  Search,
  CarFront,
  ArrowUpRight,
} from "lucide-react";
import { MobileForm } from "./account-form";
import { Copy } from "@/components/language";
import { SafetyPanel, ContactShare, type Safety } from "./safety";
import { RideOperations } from "./ride-operations";
import { LibraryPanel, type Library } from "./library";
import { TripAlerts } from "./alerts";
import { Invoice, TicketTools } from "./device";
import { Ticket } from "./ticket";
import { MemberAction } from "./member-action";
import { compareTrips } from "@/lib/trip-status";
import { ArrowRight, CalendarDays, MapPin, BadgeCheck } from "lucide-react";
import {
  MemberTools,
  type Settings,
  type Inbox,
  type Admin,
} from "@/components/member-tools";
import { DriverCheck, type Identity } from "@/components/driver-check";
import Link from "next/link";
import { DemoNotice } from "@/components/demo-notice";
import {
  Action,
  Publish,
  RefreshTrips,
  CheckoutButton,
  PaymentStatus,
} from "@/components/trip-actions";
import type { RideDetails, Money, CityOption } from "@/lib/api-types";
import { readApi } from "@/lib/server-api";
import { formatDate, formatTime, formatPrice } from "@/lib/search";

type Account = {
  id: string;
  display_name: string;
  demo: boolean;
  verified: boolean;
  identity: Identity;
};
type Offer = RideDetails & { cancelled: boolean; total_seats: number };
type Payout = {
  id: string;
  amount: number;
  origin: string;
  destination: string;
  arrival: string;
  recorded: string | null;
  status: "recorded" | "review" | "upcoming" | "ready";
};
const payoutLabels = {
  recorded: "Recorded",
  review: "Under review",
  upcoming: "Awaiting arrival",
  ready: "Awaiting settlement",
};
type Booking = {
  deadline: string;
  boarding: string;
  numbers: string;
  code: string | null;
  quote: number;
  fee: number;
  discount: number;
  id: string;
  ride: Offer;
  seats: number;
  state: string;
  total: Money;
  expires: string;
};

function Journey({ ride }: { ride: Offer }) {
  return (
    <div className="grid gap-2 border-b border-border pb-5">
      <h3 className="flex flex-wrap items-center gap-2 text-2xl font-bold">
        {ride.origin.city.name}
        <ArrowRight aria-hidden className="text-primary-strong" size={18} />
        <span className="sr-only">
          {" "}
          <Copy text={"to"} />{" "}
        </span>
        {ride.destination.city.name}
      </h3>
      <p className="flex items-center gap-2 text-sm font-medium">
        <CalendarDays size={16} aria-hidden className="text-primary-strong" />
        {formatDate(ride.origin.timestamp)} &middot;{" "}
        {formatTime(ride.origin.timestamp)} IST
      </p>
      <p className="flex items-start gap-2 text-sm text-muted-foreground">
        <MapPin
          size={16}
          aria-hidden
          className="mt-0.5 shrink-0 text-primary-strong"
        />
        <span className="wrap-anywhere">
          {ride.origin.meeting_point} &rarr; {ride.destination.meeting_point}
        </span>
      </p>
    </div>
  );
}
function route(ride: Offer) {
  return (
    ride.origin.city.name +
    " to " +
    ride.destination.city.name +
    " on " +
    formatDate(ride.origin.timestamp) +
    " at " +
    formatTime(ride.origin.timestamp) +
    " IST."
  );
}
const panel =
  "grid min-w-0 content-start gap-4 rounded-2xl border border-border bg-card p-4 sm:p-6";
export async function Dashboard({ role }: { role: "driver" | "passenger" }) {
  const driving = role === "driver";
  const login = driving ? "/login?role=driver" : "/login";
  const [
    account,
    settings,
    inbox,
    rides,
    reservations,
    catalog,
    library,
    safety,
  ] = await Promise.all([
    readApi<Account>("me", login),
    readApi<Settings>("me/settings", login),
    readApi<Inbox>("me/inbox", login),
    driving ? readApi<{ items: Offer[] }>("me/rides", login) : null,
    driving ? null : readApi<{ items: Booking[] }>("me/bookings"),
    driving ? readApi<{ items: CityOption[] }>("cities") : null,
    readApi<Library>("me/library", login),
    readApi<Safety>("me/safety", login),
  ]);
  const [admin, ledger] = await Promise.all([
    settings.moderator ? readApi<Admin>("admin") : null,
    driving && account.demo ? readApi<{ items: Payout[] }>("me/payouts") : null,
  ]);
  const payouts = ledger?.items ?? [];
  const now = new Date().getTime();
  const offerInfo = (r: Offer) => ({
    state: r.cancelled
      ? "withdrawn"
      : r.phase === "completed"
        ? "completed"
        : r.phase === "started"
          ? "started"
          : r.manifest?.some((p) => p.status === "pending")
            ? "approval"
            : "confirmed",
    timestamp: r.origin.timestamp,
  });
  const bookingInfo = (b: Booking) => ({
    state:
      b.state === "confirmed" && b.ride.phase === "started"
        ? "started"
        : b.state,
    timestamp: b.ride.origin.timestamp,
    expires: b.expires,
  });
  const offers = (rides?.items ?? []).sort((a, b) =>
    compareTrips(offerInfo(a), offerInfo(b), now),
  );
  const bookings = (reservations?.items ?? []).sort((a, b) =>
    compareTrips(bookingInfo(a), bookingInfo(b), now),
  );
  return (
    <div className="hs-workspace mx-auto max-w-[1216px] px-4 py-7 sm:px-8 sm:py-12">
      <TripAlerts unread={inbox.unread} />
      <RefreshTrips revision={inbox.revision} />
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="text-sm font-medium wrap-anywhere text-muted-foreground">
            <Copy text="Hello," /> {account.display_name}
          </p>
          <h1 className="mt-1 text-4xl font-bold tracking-[-.045em] sm:text-5xl">
            <Copy text={driving ? "My rides" : "My bookings"} />
          </h1>
        </div>
        <div className="hs-toolbar flex flex-wrap items-center gap-2">
          <Button variant="outline" asChild>
            <Link href={driving ? "/dashboard/passenger" : "/dashboard/driver"}>
              <CarFront size={17} aria-hidden />
              <Copy
                text={driving ? "Passenger dashboard" : "Driver dashboard"}
              />
            </Link>
          </Button>
          <Button
            asChild
            variant="outline"
            className="size-11 rounded-full p-0 lg:hidden"
          >
            <a href="#account-tools">
              <UserRound size={16} aria-hidden />
              <span className="sr-only">
                <Copy text="Account" />
              </span>
            </a>
          </Button>
          <Button asChild>
            <Link href="/inbox">
              <Mail size={17} aria-hidden />
              <span className="max-sm:sr-only">
                <Copy text="Messages and alerts (" />
              </span>
              <span>{inbox.unread}</span>
              <span className="max-sm:sr-only">)</span>
            </Link>
          </Button>
        </div>
      </div>
      <div className="mt-4 grid items-start gap-8 sm:mt-7 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,.56fr)] lg:gap-12">
        <div className="grid min-w-0 gap-3 sm:gap-5">
          {account.demo && (
            <DemoNotice>
              <Copy
                text={
                  settings.payment_mode === "razorpay_test"
                    ? "Razorpay test mode. Use test payment details only."
                    : "Sandbox payments only. No money moves."
                }
              />
            </DemoNotice>
          )}
          {!settings.mobile_linked && (
            <section className={panel}>
              <MobileForm
                local={settings.delivery.phone === "local"}
                mode="link"
                demo={account.demo}
              />
            </section>
          )}

          {driving && (
            <PublishPanel initial={!offers.length}>
              {Boolean(account.verified) && (
                <p className="mb-4 flex items-center gap-2 text-sm font-medium">
                  <BadgeCheck size={18} aria-hidden />
                  <Copy text={account.demo ? "Test verified" : "Verified"} />
                </p>
              )}
              {account.verified ? (
                <Publish
                  cities={catalog?.items ?? []}
                  vehicles={settings.vehicles}
                />
              ) : account.identity.mode === "hyperverge_test" ? (
                <DriverCheck key={account.id} identity={account.identity} />
              ) : account.demo ? (
                <Action
                  path="me/verifications"
                  label="Simulate driver verification"
                />
              ) : (
                <p className="break-words">
                  <Copy
                    text={
                      "Complete verification with your beta coordinator using your account reference"
                    }
                  />{" "}
                  {account.id}
                  <Copy text={". Keep documents with the identity provider."} />
                </p>
              )}
            </PublishPanel>
          )}
          {!driving && bookings.length > 0 && (
            <Link
              href="/search"
              className="hidden min-h-14 items-center sm:flex gap-3 rounded-lg bg-muted px-4 font-semibold hover:bg-border"
            >
              <Search size={19} aria-hidden />
              <Copy text="Find a ride" />
              <ArrowUpRight className="ml-auto" size={19} aria-hidden />
            </Link>
          )}
          {!bookings.length && !driving && (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-muted p-4 sm:px-9 sm:py-10">
              <div>
                <h2 className="mb-4 text-xl font-bold sm:text-2xl">
                  <Copy text={"No bookings yet."} />
                </h2>
                <Button asChild>
                  <Link href={"/search"}>
                    <Copy text={"Find a ride"} />
                    <ArrowRight size={17} aria-hidden />
                  </Link>
                </Button>
              </div>
              <Image
                src={"/images/car.svg"}
                alt=""
                width={148}
                height={148}
                className="w-[32%] max-w-40"
              />
            </div>
          )}
          <TripList
            items={
              driving
                ? offers.map((ride) => {
                    const past = Date.parse(ride.origin.timestamp) <= now;
                    return {
                      id: ride.id,
                      active: !ride.cancelled && ride.phase !== "completed",
                      card: (
                        <article id={"ride-" + ride.id} className={panel}>
                          <Journey ride={ride} />
                          <p>
                            <Copy
                              text={
                                ride.cancelled
                                  ? "Withdrawn"
                                  : past
                                    ? ride.phase === "started"
                                      ? "In transit"
                                      : ride.phase === "completed"
                                        ? "Completed"
                                        : "Ready to start"
                                    : "Scheduled"
                              }
                            />{" "}
                            · {formatPrice(ride.price_per_seat.amount_minor)}{" "}
                            <Copy text={"per seat"} />
                          </p>
                          {!ride.cancelled && !past && (
                            <p className="flex flex-wrap items-center gap-2 text-sm">
                              {Array.from(
                                { length: ride.total_seats },
                                (_, i) => (
                                  <span
                                    key={i}
                                    aria-hidden
                                    className={
                                      "h-2 w-8 rounded-full " +
                                      (i <
                                      ride.total_seats - ride.available_seats
                                        ? "bg-primary-strong"
                                        : "bg-border")
                                    }
                                  />
                                ),
                              )}
                              {ride.available_seats} / {ride.total_seats}{" "}
                              <Copy text="seats available" />
                            </p>
                          )}
                          <RideOperations
                            ride={ride}
                            past={past}
                            arrived={
                              Date.parse(ride.destination.timestamp) <= now
                            }
                          />
                          {!ride.cancelled && !past && (
                            <>
                              <Link
                                href={`/rides/${ride.id}`}
                                className="inline-flex min-h-11 items-center justify-center rounded-lg bg-muted text-sm font-semibold hover:bg-border"
                              >
                                <Copy text={"View listing"} />
                              </Link>
                              {ride.total_seats === ride.available_seats && (
                                <Action
                                  path={`rides/${ride.id}/cancel`}
                                  label="Withdraw ride"
                                  confirm={
                                    route(ride) +
                                    " This listing will disappear from search."
                                  }
                                />
                              )}
                            </>
                          )}
                        </article>
                      ),
                    };
                  })
                : bookings.map((b) => ({
                    id: b.id,
                    active:
                      ["held", "requested", "refund_pending"].includes(
                        b.state,
                      ) ||
                      (b.state === "confirmed" &&
                        b.ride.phase !== "completed" &&
                        (b.ride.phase === "started" ||
                          Date.parse(b.ride.destination.timestamp) > now)),
                    card: (
                      <article
                        id={
                          ["confirmed", "held", "requested"].includes(b.state)
                            ? "booking-ride-" + b.ride.id
                            : "booking-" + b.id
                        }
                        className={panel}
                      >
                        <Journey ride={b.ride} />
                        <p>
                          {b.ride.driver.display_name} · {b.ride.vehicle.color}{" "}
                          {b.ride.vehicle.model}
                        </p>
                        <p className="flex flex-wrap items-center gap-2 rounded-lg bg-muted px-4 py-3 text-sm font-medium capitalize">
                          <span className="font-bold">
                            <Copy text={b.state.replaceAll("_", " ")} />
                          </span>{" "}
                          · {b.seats}{" "}
                          <Copy text={b.seats === 1 ? "seat" : "seats"} />
                          <strong className="ml-auto text-lg tabular-nums">
                            {formatPrice(b.total.amount_minor)}
                          </strong>
                        </p>
                        {b.state === "held" && (
                          <CheckoutButton
                            expires={b.expires}
                            id={b.id}
                            mode={settings.payment_mode}
                          />
                        )}
                        {b.numbers && (
                          <p className="text-sm">
                            <Copy text={"Seat"} />{" "}
                            {b.numbers.split("").join(", ")}
                          </p>
                        )}
                        {b.state === "requested" && (
                          <p>
                            <Copy text={"Waiting for driver approval until"} />{" "}
                            {formatTime(b.expires)} IST.
                          </p>
                        )}
                        {b.state === "confirmed" && (
                          <>
                            <p className="capitalize">
                              <Copy
                                text={
                                  b.ride.phase === "started"
                                    ? "In transit"
                                    : (b.ride.phase ?? "scheduled")
                                }
                              />{" "}
                              &middot;{" "}
                              <Copy text={b.boarding.replace("_", " ")} />
                            </p>
                            {Date.parse(b.ride.destination.timestamp) > now && (
                              <>
                                <ContactShare links={safety.links} id={b.id} />
                                <TicketTools
                                  expires={b.ride.destination.timestamp}
                                  text={[
                                    "HumSafar" +
                                      (account.demo ? " (sandbox)" : ""),
                                    route(b.ride),
                                    "Pickup: " + b.ride.origin.meeting_point,
                                    "Drop-off: " +
                                      b.ride.destination.meeting_point,
                                    "Arrival: " +
                                      formatDate(b.ride.destination.timestamp) +
                                      " " +
                                      formatTime(b.ride.destination.timestamp) +
                                      " IST",
                                  ].join("\n")}
                                />
                              </>
                            )}
                            {b.code && (
                              <details>
                                <summary className="font-semibold cursor-pointer">
                                  <Copy text={"Boarding ticket"} />
                                </summary>
                                <p>
                                  <Copy text={"Show your driver at pickup"} />
                                </p>
                                <Ticket code={b.code} />
                                <strong className="text-3xl tracking-widest">
                                  {b.code}
                                </strong>
                              </details>
                            )}
                          </>
                        )}
                        {b.discount > 0 && (
                          <p>
                            <Copy text={"Saved"} /> {formatPrice(b.discount)}
                          </p>
                        )}
                        {account.demo &&
                          ["confirmed", "refunded", "refund_pending"].includes(
                            b.state,
                          ) && (
                            <Invoice
                              id={b.id}
                              route={route(b.ride)}
                              state={b.state}
                              paid={b.total.amount_minor}
                              discount={b.discount}
                              fee={b.fee}
                            />
                          )}
                        {b.fee > 0 && (
                          <p>
                            <Copy text={"Cancellation fee"} />{" "}
                            {formatPrice(b.fee)}
                          </p>
                        )}
                        {settings.payment_mode === "razorpay_test" &&
                          ["held", "refund_pending"].includes(b.state) && (
                            <PaymentStatus id={b.id} />
                          )}
                        {["held", "requested", "confirmed"].includes(b.state) &&
                          Date.parse(b.deadline) > now && (
                            <Action
                              path={`bookings/${b.id}/cancel`}
                              expectedFee={b.quote}
                              label="Cancel booking"
                              confirm={
                                route(b.ride) +
                                (b.quote
                                  ? " Cancellation fee " +
                                    formatPrice(b.quote) +
                                    ". "
                                  : " ") +
                                (b.state !== "confirmed"
                                  ? "Your seat hold will be released."
                                  : settings.payment_mode === "local_sandbox"
                                    ? "Your sandbox refund will be " +
                                      formatPrice(
                                        b.total.amount_minor - b.quote,
                                      ) +
                                      "."
                                    : "A test refund of " +
                                      formatPrice(
                                        b.total.amount_minor - b.quote,
                                      ) +
                                      " may take time to appear.")
                              }
                            />
                          )}
                      </article>
                    ),
                  }))
            }
          />
        </div>
        <aside id="account-tools" className="min-w-0 scroll-mt-5">
          <div className="mb-4 flex items-center gap-3">
            <span
              aria-hidden
              className="grid size-12 shrink-0 place-items-center rounded-full bg-muted"
            >
              <UserRound size={24} />
            </span>
            <div className="min-w-0">
              <h2 className="text-xl font-bold">
                <Copy text="Account" />
              </h2>
              <label className="flex items-center gap-2 text-sm text-muted-foreground">
                <Copy text="Profile" />
                <progress
                  className="h-2 w-20 accent-primary-strong"
                  value={
                    [
                      account.display_name,
                      settings.bio,
                      settings.phone_verified,
                    ].filter(Boolean).length
                  }
                  max={3}
                />
              </label>
            </div>
          </div>
          {settings.moderator && (
            <Link className="block py-3 font-bold underline" href="/admin">
              <Copy text="Operations" />
            </Link>
          )}
          <div className="hs-tools">
            {driving && account.demo && (
              <details className={panel}>
                <summary className="cursor-pointer font-bold">
                  <Copy text={"Sandbox payouts ("} />
                  {payouts.length})
                </summary>
                {!payouts.length && (
                  <p>
                    <Copy text={"No confirmed bookings yet."} />
                  </p>
                )}
                <ul className="divide-y">
                  {payouts.map((p) => (
                    <li className="py-3 text-sm" key={p.id}>
                      <div className="flex flex-wrap justify-between gap-2 font-semibold">
                        <span className="capitalize">
                          {p.origin} <Copy text={"to"} /> {p.destination}
                        </span>
                        <span>{formatPrice(p.amount)}</span>
                      </div>
                      <p>
                        <Copy text={payoutLabels[p.status]} /> &middot;{" "}
                        {formatDate(p.recorded ?? p.arrival)} &middot;{" "}
                        {p.id.slice(-8)}
                      </p>
                    </li>
                  ))}
                </ul>
              </details>
            )}
            <MemberTools
              settings={settings}
              inbox={inbox}
              name={account.display_name}
              admin={admin}
              demo={account.demo}
            />
            <SafetyPanel data={safety} demo={account.demo} />
            <LibraryPanel library={library} />
            {account.demo && settings.payment_mode === "local_sandbox" && (
              <details className={panel}>
                <summary className="cursor-pointer font-semibold">
                  <Copy text={"Offers and referrals"} />
                </summary>
                <p>
                  <Copy
                    text={
                      "Try RIDE10 or another traveller's referral on your first booking of INR 10 or more. Save 10% up to INR 50. After their referred ride is completed, the referrer earns one THANKS discount."
                    }
                  />
                </p>
                {library.referral ? (
                  <strong>
                    <Copy text={"Referral code"} /> {library.referral}
                  </strong>
                ) : (
                  <MemberAction
                    data={{ action: "invite" }}
                    label="Generate referral code"
                  />
                )}
              </details>
            )}
            <details className="text-xs text-muted-foreground">
              <summary className="cursor-pointer">
                <Copy text={"Account reference"} />
              </summary>
              <code className="break-all">{account.id}</code>
            </details>
          </div>
          <div className="mt-5">
            <Action path="auth/logout" label="Log out" destination="/" />
          </div>
        </aside>
      </div>
    </div>
  );
}
