import { BadgeCheck, Star, Users } from "lucide-react";
import Link from "next/link";
import type {
  LocationSummary,
  PublicDriver,
  RideSummary,
} from "@/lib/api-types";
import { formatPrice, formatTime } from "@/lib/search";

export function RideTimeline({
  origin,
  destination,
}: Pick<RideSummary, "origin" | "destination">) {
  return (
    <ol className="grid gap-4">
      {[origin, destination].map((stop: LocationSummary, i) => (
        <li
          key={stop.city.id}
          className="grid grid-cols-[4.9rem_0.8rem_minmax(0,1fr)] items-start gap-2.5 sm:gap-3"
        >
          <time
            dateTime={stop.timestamp}
            className="pt-0.5 text-sm font-semibold whitespace-nowrap"
          >
            {formatTime(stop.timestamp)}
          </time>
          <span aria-hidden="true" className="relative mt-1.5">
            <span className="block size-3 rounded-full border-2 border-primary bg-white" />
            {i === 0 && (
              <span className="absolute top-3 left-[5px] block h-9 w-px bg-green-300" />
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

export function DriverSummary({ driver }: { driver: PublicDriver }) {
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
        {initials}
      </span>
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
          {driver.display_name}
          {driver.identity_verified && (
            <span className="inline-flex items-center gap-1 text-xs text-primary-strong">
              <BadgeCheck className="size-4" aria-hidden="true" /> Verified
            </span>
          )}
        </p>
        <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
          {driver.rating === null ? (
            "New driver"
          ) : (
            <>
              <Star
                className="size-3 fill-amber-300 text-amber-700"
                aria-hidden="true"
              />
              {driver.rating.toFixed(1)} ({driver.review_count} reviews)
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
    <li className="relative rounded-2xl border border-border bg-white p-4 transition-all hover:border-primary/60 hover:shadow-sm focus-within:ring-2 focus-within:ring-ring sm:p-5">
      <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_auto]">
        <RideTimeline origin={origin} destination={destination} />
        <div className="flex flex-wrap items-baseline gap-2 sm:block sm:text-right">
          <p className="font-display text-2xl font-extrabold">
            {formatPrice(price_per_seat.amount_minor)}
          </p>
          <p className="text-sm text-muted-foreground">per seat</p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <DriverSummary driver={driver} />
        <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <Users className="size-4 text-primary-strong" aria-hidden="true" />
          {available_seats} {available_seats === 1 ? "seat" : "seats"} left
        </span>
        <Link
          href={`/rides/${id}`}
          aria-label={`View ${origin.city.name} to ${destination.city.name} with ${driver.display_name} at ${formatTime(origin.timestamp)}`}
          className="rounded-sm text-sm font-bold text-primary-strong after:absolute after:inset-0 after:rounded-2xl hover:underline"
        >
          View ride
        </Link>
      </div>
    </li>
  );
}
