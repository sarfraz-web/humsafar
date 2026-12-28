import { Copy } from "@/components/language";
import Image from "next/image";
import { Preview } from "@/components/discovery-tools";
import { MemberAction } from "@/components/member-action";
import type { Metadata } from "next";
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  CarFront,
  Luggage,
  Users,
} from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { DriverSummary, RideTimeline } from "@/components/ride-card";
import { Button } from "@/components/ui/button";
import { CopyRide, Reserve, DrivingEstimate } from "@/components/trip-actions";
import { readApi } from "@/lib/server-api";
import type { RideDetails } from "@/lib/api-types";
import { formatDate, formatPrice, searchHref } from "@/lib/search";

export const metadata: Metadata = { title: "Ride details" };

export default async function RidePage({
  params,
  searchParams,
}: {
  searchParams: Promise<{ leg?: string }>;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const candidate = (await searchParams).leg;
  const selected =
    typeof candidate === "string" && /^[0-3]-[1-4]$/.test(candidate)
      ? candidate
      : "";
  if (!/^[a-f0-9]{32}$/.test(id)) notFound();
  const ride = await readApi<RideDetails>("rides/" + id);
  const directions = new URLSearchParams({
    api: "1",
    origin:
      ride.origin.meeting_point + ", " + ride.origin.city.name + ", India",
    destination:
      ride.destination.meeting_point +
      ", " +
      ride.destination.city.name +
      ", India",
    travelmode: "driving",
    ...(ride.via?.length
      ? {
          waypoints: ride.via
            .map((s) => s.meeting_point + ", " + s.city.name + ", India")
            .join("|"),
        }
      : {}),
  });
  const date = ride.origin.timestamp.slice(0, 10);
  const back = searchHref({
    origin_city_id: ride.origin.city.id,
    destination_city_id: ride.destination.city.id,
    departure_date: date,
  });

  return (
    <div className="hs-detail mx-auto max-w-[1216px] px-4 py-6 sm:px-8 sm:py-10">
      <Link
        href={back}
        className="inline-flex min-h-11 items-center gap-2 rounded-full bg-muted px-4 text-sm font-medium hover:bg-border"
      >
        <ArrowLeft size={17} aria-hidden />
        <Copy text="Back to ride results" />
      </Link>
      <h1 className="mt-6 text-3xl font-bold tracking-[-0.045em] sm:text-5xl">
        {ride.origin.city.name} <Copy text={"to"} />{" "}
        {ride.destination.city.name}
      </h1>
      <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted-foreground sm:text-base">
        <CalendarDays
          className="size-5 text-primary-strong"
          aria-hidden="true"
        />
        {formatDate(ride.origin.timestamp)}
        {ride.action !== "unavailable" && (
          <a
            href="#fare"
            className="ml-auto inline-flex min-h-11 items-center gap-1 rounded-full bg-primary-strong px-4 text-sm font-medium text-primary-foreground lg:hidden"
          >
            <Copy
              text={ride.action === "reserve" ? "Choose seats" : "Seat fare"}
            />
            <ArrowUpRight className="rotate-90" size={15} aria-hidden />
          </a>
        )}
      </p>

      <div className="mt-7 grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(21rem,.75fr)] lg:gap-x-14">
        <div className="contents lg:grid lg:min-w-0 lg:gap-7">
          <section
            aria-labelledby="journey-title"
            className="order-1 min-w-0 border-t border-border pt-6"
          >
            <h2
              id="journey-title"
              className="mb-5 text-2xl font-bold tracking-tight"
            >
              <Copy text={"Your journey"} />
            </h2>
            <RideTimeline
              origin={ride.origin}
              via={ride.via}
              destination={ride.destination}
            />
            <Preview
              stops={[ride.origin, ...(ride.via ?? []), ride.destination]}
            />
            <div className="mt-4 flex flex-wrap items-start gap-2">
              <CopyRide id={ride.id} />
              {ride.action !== "login" && (
                <div>
                  <MemberAction
                    key={String(ride.favourite)}
                    label={ride.favourite ? "Remove favourite" : "Save ride"}
                    data={{
                      action: ride.favourite ? "remove" : "favourite",
                      target: ride.id,
                    }}
                  />
                </div>
              )}
            </div>
            {ride.estimates_enabled && ride.action !== "login" && (
              <DrivingEstimate id={ride.id} />
            )}
            <a
              className="mt-2 inline-flex min-h-11 items-center gap-1 text-sm font-medium underline underline-offset-4"
              href={"https://www.google.com/maps/dir/?" + directions.toString()}
              target="_blank"
              rel="noreferrer"
            >
              <Copy text="Open route in Google Maps" />
              <ArrowUpRight size={16} aria-hidden />
            </a>
          </section>
          <section
            aria-labelledby="driver-title"
            className="order-3 min-w-0 border-t border-border pt-6"
          >
            <h2
              id="driver-title"
              className="mb-5 text-2xl font-bold tracking-tight"
            >
              <Copy text={"Driver and vehicle"} />
            </h2>
            {ride.profile?.photo && (
              <Image
                width={84}
                height={84}
                unoptimized
                src={ride.profile.photo}
                alt="Driver profile photo"
                className="mb-3 rounded-full"
              />
            )}
            <DriverSummary driver={ride.driver} avatar={ride.profile?.avatar} />
            {ride.profile && (
              <div className="mt-3 grid gap-2 text-sm">
                <p>
                  {ride.profile.completed} <Copy text={"completed rides"} />
                </p>
                {ride.profile.bio && (
                  <p className="wrap-anywhere">{ride.profile.bio}</p>
                )}
                {ride.profile.reviews.map((r, i) => (
                  <blockquote
                    key={i}
                    className="rounded-xl bg-muted p-3 wrap-anywhere"
                  >
                    {r.score}/5 &middot; {r.comment}
                  </blockquote>
                ))}
              </div>
            )}
            <ul className="mt-5 grid gap-3 border-t border-border pt-5 text-sm text-muted-foreground">
              <li className="flex items-center gap-2">
                <CarFront
                  className="size-5 text-primary-strong"
                  aria-hidden="true"
                />
                {ride.vehicle.color} {ride.vehicle.model}
              </li>
              <li className="flex items-center gap-2">
                <Luggage
                  className="size-5 text-primary-strong"
                  aria-hidden="true"
                />
                {ride.luggage}
              </li>
            </ul>
            <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
              {ride.note}
            </p>
          </section>
        </div>
        <aside
          id="fare"
          tabIndex={-1}
          aria-labelledby="fare-title"
          className="hs-fare order-2 min-w-0 rounded-xl border border-border bg-card p-4 sm:p-6 lg:sticky lg:top-5"
        >
          <h2
            id="fare-title"
            className="font-display text-2xl font-bold tracking-tight"
          >
            <Copy text={"Seat fare"} />
          </h2>
          {ride.action !== "reserve" && (
            <>
              <p className="mt-3 text-3xl font-bold tracking-tight">
                {formatPrice(ride.price_per_seat.amount_minor)}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                <Copy text={"per passenger for the full route"} />
              </p>
            </>
          )}
          {ride.preferences && (
            <p className="mt-3 text-sm capitalize text-muted-foreground">
              {ride.preferences}
            </p>
          )}
          {ride.verified_only && (
            <p>
              <Copy text={"Verified mobile number required"} />
            </p>
          )}
          {!!ride.fee_bps && (
            <p>
              {ride.fee_bps / 100}
              <Copy
                text={
                  "% cancellation fee in the final 24 hours before the driver departs."
                }
              />
            </p>
          )}
          {ride.action !== "reserve" && (
            <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
              <Users
                className="size-5 text-primary-strong"
                aria-hidden="true"
              />
              {ride.available_seats}{" "}
              <Copy text={ride.available_seats === 1 ? "seat" : "seats"} />{" "}
              <Copy text={"available"} />
            </p>
          )}
          {ride.action === "manage" ? (
            <Button size="lg" className="mt-5 w-full" asChild>
              <Link href={"/dashboard/driver#ride-" + id}>
                <Copy text={"Manage ride"} />
              </Link>
            </Button>
          ) : ride.action === "booking" ? (
            <Button size="lg" className="mt-5 w-full" asChild>
              <Link href={"/dashboard/passenger#booking-ride-" + id}>
                <Copy text={"View my booking"} />
              </Link>
            </Button>
          ) : ride.action === "unavailable" ? (
            <p>
              <Copy text={"Booking unavailable."} />
            </p>
          ) : ride.action === "login" ? (
            <Button size="lg" className="mt-5 w-full" asChild>
              <Link
                href={
                  "/login?ride=" + id + (selected ? "&leg=" + selected : "")
                }
              >
                <Copy text={"Log in to reserve"} />
              </Link>
            </Button>
          ) : (
            <Reserve
              selected={selected}
              id={id}
              stops={[ride.origin, ...(ride.via ?? []), ride.destination].map(
                (stop) => stop.city.name,
              )}
              options={ride.options ?? []}
              approval={ride.approval}
              offers={ride.offers_enabled}
            />
          )}
        </aside>
      </div>
    </div>
  );
}
