import type { Metadata } from "next";
import { CalendarDays, CarFront, Luggage, Users } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DemoNotice } from "@/components/demo-notice";
import { DriverSummary, RideTimeline } from "@/components/ride-card";
import { Button } from "@/components/ui/button";
import { createDemoRideReader } from "@/lib/demo-rides";
import { formatDate, formatPrice, searchHref } from "@/lib/search";

export const metadata: Metadata = { title: "Ride details" };

export default async function RidePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const ride = await createDemoRideReader().getById(id);
  if (!ride) notFound();
  const date = ride.origin.timestamp.slice(0, 10);
  const back = searchHref({
    origin_city_id: ride.origin.city.id,
    destination_city_id: ride.destination.city.id,
    departure_date: date,
  });

  return (
    <div className="mx-auto max-w-6xl px-4 py-9 sm:px-8 sm:py-13">
      <Link
        href={back}
        className="rounded-sm text-sm font-bold text-primary-strong hover:underline"
      >
        Back to ride results
      </Link>
      <h1 className="mt-5 text-4xl font-extrabold tracking-[-0.055em] sm:text-5xl">
        {ride.origin.city.name} to {ride.destination.city.name}
      </h1>
      <p className="mt-3 flex items-center gap-2 text-muted-foreground">
        <CalendarDays
          className="size-5 text-primary-strong"
          aria-hidden="true"
        />
        {formatDate(ride.origin.timestamp)}
      </p>
      <div className="mt-6">
        <DemoNotice>
          Demo ride. The journey, driver and vehicle details below are examples.
        </DemoNotice>
      </div>
      <div className="mt-5 grid items-start gap-4 md:grid-cols-[minmax(0,1fr)_minmax(16rem,.56fr)]">
        <div className="grid gap-4">
          <section
            aria-labelledby="journey-title"
            className="rounded-2xl border border-border bg-white p-5 sm:p-6"
          >
            <h2 id="journey-title" className="mb-5 text-xl font-extrabold">
              Your journey
            </h2>
            <RideTimeline origin={ride.origin} destination={ride.destination} />
          </section>
          <section
            aria-labelledby="driver-title"
            className="rounded-2xl border border-border bg-white p-5 sm:p-6"
          >
            <h2 id="driver-title" className="mb-5 text-xl font-extrabold">
              Driver and vehicle
            </h2>
            <DriverSummary driver={ride.driver} />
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
          aria-labelledby="fare-title"
          className="rounded-2xl border border-border bg-white p-5 sm:p-6 md:sticky md:top-4"
        >
          <h2 id="fare-title" className="font-display text-xl font-extrabold">
            Seat fare
          </h2>
          <p className="mt-2 font-display text-4xl font-extrabold">
            {formatPrice(ride.price_per_seat.amount_minor)}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">per passenger</p>
          <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
            <Users className="size-5 text-primary-strong" aria-hidden="true" />
            {ride.available_seats}{" "}
            {ride.available_seats === 1 ? "seat" : "seats"} available
          </p>
          <Button asChild className="mt-5 w-full">
            <Link href="/login">Preview passenger sign-in</Link>
          </Button>
        </aside>
      </div>
    </div>
  );
}
