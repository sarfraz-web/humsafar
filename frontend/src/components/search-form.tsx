"use client";
import { Copy } from "@/components/language";

import { useLanguage } from "./language";

import {
  ArrowLeftRight,
  CalendarDays,
  ChevronDown,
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
import { CityPicker } from "./city-picker";
import { QuickSearch, remember } from "./discovery-tools";
import { Button } from "@/components/ui/button";
import type { RideSearchRequest } from "@/lib/api-types";
import type { CityOption } from "@/lib/api-types";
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
    <div className="hs-field flex min-w-0 items-center gap-2.5 rounded-xl px-2 py-2.5 transition-colors focus-within:bg-background min-[421px]:px-3">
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
          <Copy text={label} />
        </label>
        <div className="relative mt-0.5">{children}</div>
      </div>
    </div>
  );
}

export function SearchForm({
  cities: initialCities,
  today,
  initial,
  className,
}: {
  cities: CityOption[];
  today: string;
  initial?: RideSearchRequest;
  className?: string;
}) {
  const { language, t } = useLanguage();
  const id = useId();
  const [cities, setCities] = useState(initialCities);
  function picked(city: CityOption, setter: (value: string) => void) {
    setCities((list) => [city, ...list.filter((c) => c.id !== city.id)]);
    setter(city.id);
    setError("");
  }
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
    if (!origin || !destination) {
      setError(t("Select city"));
      return;
    }
    if (origin === destination) {
      setError(t("Choose two different cities for an intercity ride."));
      return;
    }
    setError("");
    remember(origin, destination);
    startTransition(() =>
      router.push(
        searchHref({
          origin_city_id: origin,
          destination_city_id: destination,
          departure_date: date,
          passengers,
          max_price: initial?.max_price,
          after_hour: initial?.after_hour,
          via_city_id: [origin, destination].includes(
            initial?.via_city_id ?? "",
          )
            ? undefined
            : initial?.via_city_id,
          sort: initial?.sort === "price" ? "price" : undefined,
        }),
      ),
    );
  }

  return (
    <form
      lang={language}
      aria-label={t("Search for intercity rides")}
      aria-busy={pending}
      action="/search"
      onSubmit={submit}
      className={cn(
        "hs-route-form rounded-xl border border-border bg-card p-2.5",
        className,
      )}
    >
      <div className="hs-fields grid grid-cols-2 items-center gap-1 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_minmax(0,.9fr)_minmax(0,.8fr)_auto] lg:gap-2">
        <div className="hs-stops col-span-2 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center border-b border-border pb-1 sm:col-span-3 lg:col-span-3 lg:border-0 lg:pb-0">
          <Field
            id={`${id}-origin`}
            label={t("Leaving from")}
            icon={
              <span className="block size-3 rounded-full border-[4px] border-current" />
            }
          >
            <CityPicker
              id={id + "-origin"}
              name="origin_city_id"
              label={t("Leaving from")}
              placeholder={t("Leaving from")}
              value={origin}
              cities={cities}
              className="text-base font-semibold"
              onPick={(c) => picked(c, setOrigin)}
            />
          </Field>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={t("Swap departure and destination")}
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
            label={t("Going to")}
            icon={<span className="block size-3 border-[4px] border-current" />}
          >
            <CityPicker
              id={id + "-destination"}
              name="destination_city_id"
              label={t("Going to")}
              placeholder={t("Going to")}
              value={destination}
              cities={cities}
              className="text-base font-semibold"
              onPick={(c) => picked(c, setDestination)}
            />
          </Field>
        </div>
        <div className="lg:border-l lg:border-border">
          <Field
            id={`${id}-date`}
            label={t("Date")}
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
            label={t("Passengers")}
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
                    {count} {t(count === 1 ? "adult" : "adults")}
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
          {t(pending ? "Searching." : "Search rides")}
        </Button>
      </div>
      <QuickSearch
        cities={cities}
        onCity={(city) =>
          setCities((list) =>
            list.some((c) => c.id === city.id) ? list : [city, ...list],
          )
        }
        choose={(a, b) => {
          if (a) setOrigin(a);
          if (b) setDestination(b);
          setError("");
        }}
      />
      {error && (
        <p
          id={`${id}-error`}
          role="alert"
          className="px-3 pt-2 pb-1 text-sm font-medium text-red-800"
        >
          <Copy text={error} />
        </p>
      )}
    </form>
  );
}
