"use client";

import {
  ArrowLeftRight,
  CalendarDays,
  ChevronDown,
  CircleDot,
  MapPin,
  Search,
  Users,
} from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useId,
  useState,
  useTransition,
  type FormEvent,
  type ReactNode,
} from "react";
import { Button } from "@/components/ui/button";
import type { RideSearchRequest } from "@/lib/api-types";
import { cities } from "@/lib/demo-rides";
import {
  addDays,
  demoWindowDays,
  maxPassengers,
  searchHref,
} from "@/lib/search";
import { cn } from "@/lib/utils";

const fieldClass =
  "min-w-0 w-full appearance-none rounded-sm bg-transparent pr-5 text-base font-semibold outline-offset-2";

function Field({
  id,
  label,
  icon,
  children,
}: {
  id: string;
  label: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 items-center gap-2.5 rounded-xl px-2 py-2.5 transition-colors focus-within:bg-background min-[421px]:px-3">
      <span
        className="hidden shrink-0 text-primary-strong min-[421px]:block"
        aria-hidden="true"
      >
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <label
          htmlFor={id}
          className="block text-[0.8125rem] font-medium text-muted-foreground"
        >
          {label}
        </label>
        <div className="relative mt-0.5">{children}</div>
      </div>
    </div>
  );
}

export function SearchForm({
  today,
  initial,
  className,
}: {
  today: string;
  initial?: RideSearchRequest;
  className?: string;
}) {
  const id = useId();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [origin, setOrigin] = useState(initial?.origin_city_id ?? "");
  const [destination, setDestination] = useState(
    initial?.destination_city_id ?? "",
  );
  const [date, setDate] = useState(
    initial?.departure_date ?? addDays(today, 1),
  );
  const [passengers, setPassengers] = useState(initial?.passengers ?? 1);
  const [error, setError] = useState("");
  const chevron = (
    <ChevronDown
      className="pointer-events-none absolute top-1/2 right-0 size-3.5 -translate-y-1/2 text-muted-foreground"
      aria-hidden="true"
    />
  );

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (origin === destination) {
      setError("Choose two different cities for an intercity ride.");
      return;
    }
    setError("");
    startTransition(() =>
      router.push(
        searchHref({
          origin_city_id: origin,
          destination_city_id: destination,
          departure_date: date,
          passengers,
          sort: initial?.sort === "price" ? "price" : undefined,
        }),
      ),
    );
  }

  return (
    <form
      aria-label="Search for intercity rides"
      aria-busy={pending}
      action="/search"
      onSubmit={submit}
      className={cn(
        "rounded-[1.35rem] border border-border bg-white p-2.5 shadow-[0_12px_45px_-22px_#0b3b2a50]",
        className,
      )}
    >
      <div className="grid grid-cols-2 items-center gap-1 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_minmax(0,.9fr)_minmax(0,.8fr)_auto] lg:gap-2">
        <div className="col-span-2 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center border-b border-border pb-1 sm:col-span-3 lg:col-span-3 lg:border-0 lg:pb-0">
          <Field
            id={`${id}-origin`}
            label="Leaving from"
            icon={<CircleDot className="size-[1.15rem]" />}
          >
            <select
              id={`${id}-origin`}
              name="origin_city_id"
              className={fieldClass}
              required
              value={origin}
              onChange={(event) => {
                setOrigin(event.target.value);
                setError("");
              }}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? `${id}-error` : undefined}
            >
              <option value="" disabled>
                Select city
              </option>
              {cities.map((city) => (
                <option key={city.id} value={city.id}>
                  {city.name}
                </option>
              ))}
            </select>
            {chevron}
          </Field>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Swap departure and destination"
            className="size-8 rounded-full text-primary-strong sm:size-9"
            onClick={() => {
              setOrigin(destination);
              setDestination(origin);
              setError("");
            }}
          >
            <ArrowLeftRight className="size-4" aria-hidden="true" />
          </Button>
          <Field
            id={`${id}-destination`}
            label="Going to"
            icon={<MapPin className="size-[1.15rem]" />}
          >
            <select
              id={`${id}-destination`}
              name="destination_city_id"
              className={fieldClass}
              required
              value={destination}
              onChange={(event) => {
                setDestination(event.target.value);
                setError("");
              }}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? `${id}-error` : undefined}
            >
              <option value="" disabled>
                Select city
              </option>
              {cities.map((city) => (
                <option key={city.id} value={city.id}>
                  {city.name}
                </option>
              ))}
            </select>
            {chevron}
          </Field>
        </div>
        <div className="lg:border-l lg:border-border">
          <Field
            id={`${id}-date`}
            label="Date"
            icon={<CalendarDays className="size-[1.15rem]" />}
          >
            <input
              id={`${id}-date`}
              name="departure_date"
              className={cn(
                fieldClass,
                "min-h-6 p-0 text-sm sm:text-base",
                !date && "text-muted-foreground",
              )}
              type="date"
              min={today}
              max={addDays(today, demoWindowDays)}
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
          </Field>
        </div>
        <div className="border-l border-border">
          <Field
            id={`${id}-passengers`}
            label="Passengers"
            icon={<Users className="size-[1.15rem]" />}
          >
            <select
              id={`${id}-passengers`}
              name="passengers"
              className={fieldClass}
              value={passengers}
              onChange={(event) => setPassengers(Number(event.target.value))}
            >
              {Array.from({ length: maxPassengers }, (_, i) => i + 1).map(
                (count) => (
                  <option key={count} value={count}>
                    {count} {count === 1 ? "adult" : "adults"}
                  </option>
                ),
              )}
            </select>
            {chevron}
          </Field>
        </div>
        <Button
          size="lg"
          type="submit"
          className="col-span-2 m-0.5 sm:col-span-1 lg:m-0 lg:h-[3.4rem] lg:px-6"
          disabled={pending}
        >
          <Search className="size-[1.05rem]" aria-hidden="true" />
          {pending ? "Searching…" : "Search rides"}
        </Button>
      </div>
      {error && (
        <p
          id={`${id}-error`}
          role="alert"
          className="px-3 pt-2 pb-1 text-sm font-medium text-red-800"
        >
          {error}
        </p>
      )}
    </form>
  );
}
