import type { Metadata } from "next";
import { CalendarDays, Search } from "lucide-react";
import Link from "next/link";
import { DemoNotice } from "@/components/demo-notice";
import { RideCard } from "@/components/ride-card";
import { SearchForm } from "@/components/search-form";
import { Button } from "@/components/ui/button";
import { cities, cityIds, createDemoRideReader } from "@/lib/demo-rides";
import {
  addDays,
  formatDate,
  parseSearch,
  searchHref,
  todayInIndia,
} from "@/lib/search";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Find a ride" };

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const today = todayInIndia();
  const { input, invalid } = parseSearch(await searchParams, today, cityIds);
  const { items } = invalid
    ? { items: [] }
    : await createDemoRideReader(today).search(input);
  const origin = cities.find(({ id }) => id === input.origin_city_id);
  const destination = cities.find(({ id }) => id === input.destination_city_id);
  const route =
    origin && destination
      ? `${origin.name} to ${destination.name}`
      : "Find an intercity ride";
  const day = input.departure_date ?? addDays(today, 1);
  const sorts = [
    { value: "departure", label: "Earliest departure" },
    { value: "price", label: "Lowest fare" },
  ] as const;

  return (
    <div className="mx-auto max-w-7xl px-4 py-9 sm:px-8 sm:py-13">
      <h1 className="text-4xl font-extrabold tracking-[-0.055em] sm:text-5xl">
        {route}
      </h1>
      <p className="mt-2 text-muted-foreground">
        Compare departure times, pickup points and fares.
      </p>
      <SearchForm
        key={searchHref(input)}
        today={today}
        initial={input}
        className="mt-6"
      />
      <div className="mx-auto mt-8 max-w-4xl">
        <DemoNotice>
          Demo results. Rides, profiles and fares are sample data.
        </DemoNotice>
        {invalid ? (
          <div
            className="mt-5 rounded-2xl border border-border bg-white p-6"
            role="status"
          >
            <h2 className="text-xl font-extrabold">Check your search</h2>
            <p className="mt-2 text-muted-foreground">
              Enter two different cities, up to four passengers and a date
              within the next 30 days.
            </p>
            <Button variant="outline" asChild className="mt-4">
              <Link href="/search">Reset search</Link>
            </Button>
          </div>
        ) : (
          <>
            <div className="mt-6 mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-extrabold">
                  {items.length} {items.length === 1 ? "ride" : "rides"} found
                </h2>
                <p className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
                  <CalendarDays
                    className="size-4 text-primary-strong"
                    aria-hidden="true"
                  />
                  {formatDate(`${day}T00:00:00+05:30`)} · {input.passengers}{" "}
                  {input.passengers === 1 ? "passenger" : "passengers"}
                </p>
              </div>
              {items.length > 0 && (
                <nav aria-label="Sort rides" className="flex flex-wrap gap-2">
                  {sorts.map(({ value, label }) => (
                    <Link
                      key={value}
                      href={searchHref({ ...input, sort: value })}
                      scroll={false}
                      aria-current={input.sort === value ? "true" : undefined}
                      className={cn(
                        "rounded-full border border-border bg-white px-3 py-2 text-sm font-semibold text-muted-foreground hover:border-primary",
                        input.sort === value &&
                          "border-green-300 bg-green-100 text-green-950",
                      )}
                    >
                      {label}
                    </Link>
                  ))}
                </nav>
              )}
            </div>
            {items.length > 0 ? (
              <ul className="grid gap-3">
                {items.map((ride) => (
                  <RideCard key={ride.id} ride={ride} />
                ))}
              </ul>
            ) : (
              <div className="rounded-2xl border border-border bg-white px-5 py-10 text-center">
                <Search
                  className="mx-auto mb-3 size-7 text-primary-strong"
                  aria-hidden="true"
                />
                <h3 className="text-xl font-extrabold">
                  No demo rides match this search
                </h3>
                <p className="mt-2 text-muted-foreground">
                  Try a popular route or adjust the passenger count.
                </p>
                <Button asChild variant="outline" className="mt-5">
                  <Link href="/#popular-routes">Explore popular routes</Link>
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
