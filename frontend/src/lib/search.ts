import type { RideSearchRequest } from "./api-types";

export const maxPassengers = 4;
export const demoWindowDays = 30;

export function todayInIndia(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(
    now,
  );
}

export function addDays(date: string, days: number) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function isCalendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

type Query = Record<string, string | string[] | undefined>;

export function parseSearch(
  query: Query,
  today: string,
  cityIds: ReadonlySet<string>,
) {
  const get = (key: string) =>
    typeof query[key] === "string" ? query[key] : undefined;
  const origin = get("origin_city_id");
  const destination = get("destination_city_id");
  const date = get("departure_date");
  const passengers = get("passengers");
  const sort = get("sort");
  const invalid =
    Object.values(query).some(Array.isArray) ||
    Boolean(origin && !cityIds.has(origin)) ||
    Boolean(destination && !cityIds.has(destination)) ||
    Boolean(origin && origin === destination) ||
    Boolean(
      date &&
      (!isCalendarDate(date) ||
        date < today ||
        date > addDays(today, demoWindowDays)),
    ) ||
    Boolean(passengers && !/^[1-4]$/.test(passengers)) ||
    Boolean(sort && sort !== "price" && sort !== "departure");
  const input: RideSearchRequest = {
    origin_city_id: origin && cityIds.has(origin) ? origin : undefined,
    destination_city_id:
      destination && cityIds.has(destination) ? destination : undefined,
    departure_date:
      date &&
      isCalendarDate(date) &&
      date >= today &&
      date <= addDays(today, demoWindowDays)
        ? date
        : undefined,
    passengers:
      passengers && /^[1-4]$/.test(passengers) ? Number(passengers) : 1,
    sort: sort === "price" ? "price" : "departure",
  };
  return { input, invalid };
}

export function searchHref(input: Partial<RideSearchRequest> = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  const query = params.toString();
  return query ? `/search?${query}` : "/search";
}

const indiaTime = { timeZone: "Asia/Kolkata" } as const;
const moneyFormat = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
});
const dateFormat = new Intl.DateTimeFormat("en-IN", {
  ...indiaTime,
  weekday: "short",
  day: "numeric",
  month: "short",
});
const timeFormat = new Intl.DateTimeFormat("en-IN", {
  ...indiaTime,
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

export const formatPrice = (paise: number) => moneyFormat.format(paise / 100);
export const formatDate = (timestamp: string) =>
  dateFormat.format(new Date(timestamp));
export const formatTime = (timestamp: string) =>
  timeFormat.format(new Date(timestamp));
