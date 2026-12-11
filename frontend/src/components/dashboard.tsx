import {
  CalendarDays,
  CarFront,
  ClipboardList,
  MapPin,
  Plus,
  Search,
  Users,
} from "lucide-react";
import Link from "next/link";
import { DemoNotice } from "@/components/demo-notice";
import { RideCard } from "@/components/ride-card";
import { Button } from "@/components/ui/button";
import { createDemoRideReader } from "@/lib/demo-rides";
import { cn } from "@/lib/utils";

const roles = ["passenger", "driver"] as const;

export async function Dashboard({ role }: { role: (typeof roles)[number] }) {
  const driver = role === "driver";
  const { items } = await createDemoRideReader().search({
    origin_city_id: driver ? "bengaluru" : "pune",
    destination_city_id: driver ? "mysuru" : "mumbai",
    passengers: 1,
    sort: "departure",
  });
  const sampleRide = items[0];
  const stats = driver
    ? [
        { label: "Sample published rides", icon: CarFront, value: 1 },
        {
          label: "Sample open seats",
          icon: Users,
          value: sampleRide.available_seats,
        },
      ]
    : [
        { label: "Sample upcoming rides", icon: CalendarDays, value: 1 },
        { label: "Sample completed rides", icon: ClipboardList, value: 0 },
      ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-9 sm:px-8 sm:py-13">
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <h1 className="text-4xl font-extrabold tracking-[-0.055em] sm:text-5xl">
            {driver ? "Driver dashboard" : "Passenger dashboard"}
          </h1>
          <p className="mt-2 text-muted-foreground">
            {driver
              ? "Review the rides you’d offer and the seats you’d share."
              : "See upcoming trips and explore your next ride."}
          </p>
        </div>
        <Button asChild>
          <Link href={driver ? "#publish" : "/search"}>
            {driver ? (
              <Plus className="size-4" aria-hidden="true" />
            ) : (
              <Search className="size-4" aria-hidden="true" />
            )}
            {driver ? "Publish a ride" : "Find a ride"}
          </Link>
        </Button>
      </div>
      <nav
        className="mt-6 flex w-fit flex-wrap gap-1 rounded-xl border border-border bg-white p-1"
        aria-label="Dashboard views"
      >
        {roles.map((value) => (
          <Link
            key={value}
            href={`/dashboard/${value}`}
            aria-current={role === value ? "page" : undefined}
            className={cn(
              "rounded-lg px-4 py-2 text-sm font-semibold capitalize text-muted-foreground hover:bg-muted",
              value === role && "bg-green-100 text-green-950",
            )}
          >
            {value}
          </Link>
        ))}
      </nav>
      <div className="mt-5">
        <DemoNotice>
          Demo dashboard. The rides, counts and driver profiles are examples.
        </DemoNotice>
      </div>
      <dl className="mt-5 grid grid-cols-2 gap-3">
        {stats.map(({ label, icon: Icon, value }) => (
          <div
            key={label}
            className="rounded-2xl border border-border bg-white p-4 sm:p-5"
          >
            <Icon
              className="mb-3 size-5 text-primary-strong"
              aria-hidden="true"
            />
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="mt-1 font-display text-3xl font-extrabold">
              {value}
            </dd>
          </div>
        ))}
      </dl>
      <div className="mt-7 grid items-start gap-6 md:grid-cols-[1fr_.72fr]">
        <section aria-labelledby="upcoming">
          <h2 id="upcoming" className="mb-4 text-2xl font-extrabold">
            {driver ? "Your published rides" : "Your upcoming rides"}
          </h2>
          <ul>
            <RideCard ride={sampleRide} />
          </ul>
        </section>
        {driver ? (
          <section
            id="publish"
            aria-labelledby="publish-heading"
            tabIndex={-1}
            className="rounded-2xl border border-border bg-white p-5"
          >
            <h2 id="publish-heading" className="text-xl font-extrabold">
              Publish a ride preview
            </h2>
            <p className="mt-2 leading-relaxed text-muted-foreground">
              Have these details ready to offer space on your drive.
            </p>
            <ul className="mt-4 grid gap-3 text-sm text-muted-foreground">
              <li className="flex items-center gap-2">
                <MapPin
                  className="size-4 shrink-0 text-primary-strong"
                  aria-hidden="true"
                />
                Departure, destination and meeting points
              </li>
              <li className="flex items-center gap-2">
                <CalendarDays
                  className="size-4 shrink-0 text-primary-strong"
                  aria-hidden="true"
                />
                Date and departure time
              </li>
              <li className="flex items-center gap-2">
                <Users
                  className="size-4 shrink-0 text-primary-strong"
                  aria-hidden="true"
                />
                Vehicle, available seats and per-seat fare
              </li>
            </ul>
            <p className="mt-4 border-t border-border pt-4 text-sm font-medium text-muted-foreground">
              Live ride publishing is planned for a later milestone.
            </p>
          </section>
        ) : (
          <section
            aria-labelledby="past-rides"
            className="rounded-2xl border border-border bg-white p-5"
          >
            <h2 id="past-rides" className="text-xl font-extrabold">
              Past rides
            </h2>
            <p className="mt-2 leading-relaxed text-muted-foreground">
              There are no completed trips in this demo account.
            </p>
          </section>
        )}
      </div>
    </div>
  );
}
