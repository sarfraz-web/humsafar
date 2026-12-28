import { Copy } from "@/components/language";
import {
  BadgeCheck,
  Star,
  Users,
  Leaf,
  CarFront,
  Mountain,
  Sun,
} from "lucide-react";
import Link from "next/link";
import type {
  LocationSummary,
  PublicDriver,
  RideSummary,
} from "@/lib/api-types";
import { formatDate, formatPrice, formatTime } from "@/lib/search";

export function RideTimeline({
  origin,
  destination,
  via = [],
}: Pick<RideSummary, "origin" | "destination"> & { via?: LocationSummary[] }) {
  return (
    <ol className="grid gap-4">
      {[origin, ...via, destination].map((stop: LocationSummary, i) => (
        <li
          key={stop.city.id}
          className="grid grid-cols-[4.9rem_0.8rem_minmax(0,1fr)] items-start gap-2.5 sm:gap-3"
        >
          <time
            dateTime={stop.timestamp}
            className="pt-0.5 text-sm font-semibold whitespace-nowrap"
          >
            {formatTime(stop.timestamp)}
            {i > 0 &&
              formatDate(origin.timestamp) !== formatDate(stop.timestamp) && (
                <span className="block text-xs">
                  {formatDate(stop.timestamp)}
                </span>
              )}
          </time>
          <span aria-hidden="true" className="relative mt-1.5 self-stretch">
            <span
              className={
                "block size-3 border-[4px] border-foreground bg-card " +
                (i <= via.length ? "rounded-full" : "")
              }
            />
            {i <= via.length && (
              <span className="absolute top-3 -bottom-[1.375rem] left-[5.5px] block w-px bg-foreground" />
            )}
          </span>
          <div>
            <p className="font-semibold">{stop.city.name}</p>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {stop.meeting_point}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function DriverSummary({
  driver,
  avatar,
}: {
  driver: PublicDriver;
  avatar?: string | null;
}) {
  const icons = { leaf: Leaf, car: CarFront, mountain: Mountain, sun: Sun };
  const Icon =
    avatar && Object.hasOwn(icons, avatar)
      ? icons[avatar as keyof typeof icons]
      : null;
  const initials = driver.display_name
    .split(" ")
    .map((part) => part[0])
    .join("");

  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <span
        aria-hidden="true"
        className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-sm font-bold text-primary-strong"
      >
        {Icon ? <Icon className="size-5" /> : initials.slice(0, 2)}
      </span>
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
          {driver.display_name}
          {driver.identity_verified && (
            <span className="inline-flex items-center gap-1 text-xs text-primary-strong">
              <BadgeCheck className="size-4" aria-hidden="true" />{" "}
              <Copy text={"Verified"} />
            </span>
          )}
        </p>
        <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
          {driver.rating === null ? (
            <Copy text="New driver" />
          ) : (
            <>
              <Star
                className="size-3 fill-amber-300 text-amber-700"
                aria-hidden="true"
              />
              {driver.rating.toFixed(1)} ({driver.review_count}{" "}
              <Copy text={"reviews)"} />
            </>
          )}
        </p>
      </div>
    </div>
  );
}

export function RideCard({ ride }: { ride: RideSummary }) {
  const { origin, destination, price_per_seat, available_seats, driver, id } =
    ride;
  return (
    <li className="hs-ride relative rounded-2xl border border-border bg-white p-4 transition-all hover:border-primary/60 hover:shadow-sm focus-within:ring-2 focus-within:ring-ring sm:p-5">
      <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_auto]">
        <RideTimeline origin={origin} destination={destination} />
        <div className="flex flex-wrap items-baseline gap-2 sm:block sm:text-right">
          <p className="font-display text-2xl font-extrabold">
            {formatPrice(price_per_seat.amount_minor)}
          </p>
          <p className="text-sm text-muted-foreground">
            <Copy text={"per seat"} />
          </p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <DriverSummary driver={driver} />
        <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <Users className="size-4 text-primary-strong" aria-hidden="true" />
          {available_seats}{" "}
          <Copy text={available_seats === 1 ? "seat" : "seats"} />{" "}
          <Copy text={"left"} />
        </span>
        <Link
          href={`/rides/${id}` + (ride.segment ? "?leg=" + ride.segment : "")}
          aria-label={`View ${origin.city.name} to ${destination.city.name} with ${driver.display_name} at ${formatTime(origin.timestamp)}`}
          className="inline-flex min-h-11 items-center rounded-lg bg-primary-strong px-4 text-sm font-medium text-primary-foreground after:absolute after:inset-0 after:rounded-2xl hover:opacity-80"
        >
          <Copy text={"View ride"} />
        </Link>
      </div>
    </li>
  );
}
