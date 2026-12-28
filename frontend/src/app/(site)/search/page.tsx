import { CityPicker } from "@/components/city-picker";
import { Copy } from "@/components/language";
import { readApi } from "@/lib/server-api";
import type { RideSearchResponse } from "@/lib/api-types";
import { MemberAction } from "@/components/member-action";
import { cookies } from "next/headers";
import type { Metadata } from "next";
import { CalendarDays, Search } from "lucide-react";
import Link from "next/link";

import { RideCard } from "@/components/ride-card";
import { SearchForm } from "@/components/search-form";
import { Button } from "@/components/ui/button";
import type { CityOption } from "@/lib/api-types";
import {
  addDays,
  formatDate,
  formatPrice,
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
  const query = await searchParams;
  const { items: cities } = await readApi<{ items: CityOption[] }>("cities");
  const cityIds = new Set(cities.map((c) => c.id));
  const { input, invalid } = parseSearch(query, today, cityIds);
  const cursor =
    typeof query.cursor === "string" && /^\d{1,6}$/.test(query.cursor)
      ? query.cursor
      : "0";
  const params = new URLSearchParams(searchHref(input).split("?")[1]);
  params.set("cursor", cursor);
  const { items, next_cursor } = invalid
    ? { items: [], next_cursor: null }
    : await readApi<RideSearchResponse>("rides?" + params.toString());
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
        {origin && destination ? (
          <>
            {origin.name} <Copy text="to" /> {destination.name}
          </>
        ) : (
          <Copy text={route} />
        )}
      </h1>
      <p className="mt-2 text-muted-foreground">
        <Copy text={"Compare departure times, pickup points and fares."} />
      </p>
      {origin && destination && (await cookies()).has("humsafar_session") && (
        <div className="mt-3 w-fit">
          <MemberAction
            data={{
              action: "watch",
              origin: origin.id,
              destination: destination.id,
            }}
            label="Get route alerts"
          />
        </div>
      )}
      <SearchForm
        cities={cities}
        key={searchHref(input)}
        today={today}
        initial={input}
        className="mt-6"
      />
      <details className="mx-auto mt-5 max-w-4xl rounded-2xl border border-border bg-white p-4">
        <summary className="cursor-pointer font-bold">
          <Copy text={"More filters"} />
        </summary>
        <form
          key={searchHref(input)}
          action="/search"
          className="mt-4 grid items-end gap-3 sm:grid-cols-4"
        >
          {Object.entries(input).map(
            ([k, v]) =>
              v !== undefined &&
              !["via_city_id", "after_hour", "max_price"].includes(k) && (
                <input type="hidden" key={k} name={k} value={v} />
              ),
          )}
          <div>
            <Copy text="Via" />
            <CityPicker
              label="Via"
              name="via_city_id"
              optional
              cities={cities}
              omit={[
                input.origin_city_id ?? "",
                input.destination_city_id ?? "",
              ]}
              defaultId={input.via_city_id}
              className="mt-1 w-full rounded-xl border p-2"
            />
          </div>
          <label>
            <Copy text={"Depart after (IST)"} />
            <select
              name="after_hour"
              defaultValue={input.after_hour}
              className="mt-1 w-full rounded-xl border p-2"
            >
              <option value="">
                <Copy text={"Any time"} />
              </option>
              {Array.from({ length: 24 }, (_, i) => (
                <option value={i} key={i}>
                  {i.toString().padStart(2, "0")}:00
                </option>
              ))}
            </select>
          </label>
          <label>
            <Copy text={"Max per seat"} />
            <select
              name="max_price"
              defaultValue={input.max_price}
              className="mt-1 w-full rounded-xl border p-2"
            >
              <option value="">
                <Copy text={"Any fare"} />
              </option>
              {[250, 400, 500, 750, 1000, 1500, 2000].map((n) => (
                <option value={n * 100} key={n}>
                  {formatPrice(n * 100)}
                </option>
              ))}
            </select>
          </label>
          <Button>
            <Copy text={"Apply filters"} />
          </Button>
        </form>
      </details>
      <div className="mx-auto mt-8 max-w-4xl">
        {invalid ? (
          <div
            className="mt-5 rounded-2xl border border-border bg-white p-6"
            role="status"
          >
            <h2 className="text-xl font-extrabold">
              <Copy text={"Check your search"} />
            </h2>
            <p className="mt-2 text-muted-foreground">
              <Copy
                text={
                  "Enter two different cities, up to four passengers and a date within the next 30 days."
                }
              />
            </p>
            <Button variant="outline" asChild className="mt-4">
              <Link href="/search">
                <Copy text={"Reset search"} />
              </Link>
            </Button>
          </div>
        ) : (
          <>
            <div className="mt-6 mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-extrabold">
                  {items.length}{" "}
                  <Copy text={items.length === 1 ? "ride" : "rides"} />{" "}
                  <Copy text={"found"} />
                </h2>
                <p className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
                  <CalendarDays
                    className="size-4 text-primary-strong"
                    aria-hidden="true"
                  />
                  {formatDate(`${day}T00:00:00+05:30`)} · {input.passengers}{" "}
                  <Copy
                    text={input.passengers === 1 ? "passenger" : "passengers"}
                  />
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
                      <Copy text={label} />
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
                {next_cursor && (
                  <li>
                    <Link
                      className="font-bold underline"
                      href={searchHref(input) + "&cursor=" + next_cursor}
                    >
                      <Copy text={"Next rides"} />
                    </Link>
                  </li>
                )}
              </ul>
            ) : (
              <div className="rounded-2xl border border-border bg-white px-5 py-10 text-center">
                <Search
                  className="mx-auto mb-3 size-7 text-primary-strong"
                  aria-hidden="true"
                />
                <h3 className="text-xl font-extrabold">
                  <Copy text={"No rides match this search"} />
                </h3>
                <p className="mt-2 text-muted-foreground">
                  <Copy
                    text={"Try a popular route or adjust the passenger count."}
                  />
                </p>
                <Button asChild variant="outline" className="mt-5">
                  <Link href="/#popular-routes">
                    <Copy text={"Explore upcoming routes"} />
                  </Link>
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
