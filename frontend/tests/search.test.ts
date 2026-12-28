import assert from "node:assert/strict";
import { test } from "node:test";
import { cityIds, createDemoRideReader } from "../src/lib/demo-rides";
import {
  addDays,
  formatPrice,
  isCalendarDate,
  parseSearch,
  searchHref,
  todayInIndia,
} from "../src/lib/search";

const today = "2026-12-03";

test("the demo calendar uses the date in India", () => {
  assert.equal(todayInIndia(new Date("2026-12-02T19:00:00.000Z")), today);
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(isCalendarDate("2027-02-29"), false);
  assert.equal(isCalendarDate("2028-02-29"), true);
});

test("search validates city IDs, dates, seat counts and duplicate parameters", () => {
  const parse = (query: Parameters<typeof parseSearch>[0]) =>
    parseSearch(query, today, cityIds);
  assert.equal(
    parse({ origin_city_id: "pune", destination_city_id: "pune" }).invalid,
    true,
  );
  assert.equal(parse({ origin_city_id: "unknown" }).invalid, true);
  assert.equal(parse({ departure_date: "2026-12-02" }).invalid, true);
  assert.equal(parse({ departure_date: "2027-01-03" }).invalid, true);
  assert.equal(parse({ passengers: "5" }).invalid, true);
  assert.equal(parse({ passengers: ["1", "2"] }).invalid, true);
  const { input, invalid } = parse({
    origin_city_id: "pune",
    destination_city_id: "mumbai",
    departure_date: today,
    passengers: "4",
    sort: "price",
  });
  assert.equal(invalid, false);
  assert.equal(
    searchHref(input),
    "/search?origin_city_id=pune&destination_city_id=mumbai&departure_date=2026-12-03&passengers=4&sort=price",
  );
});

test("search filters by direction and capacity and can retrieve a selected ride", async () => {
  const rides = createDemoRideReader(today);
  const { items } = await rides.search({
    origin_city_id: "mumbai",
    destination_city_id: "pune",
    passengers: 4,
    sort: "price",
  });
  assert.equal(items.length, 1);
  const [ride] = items;
  assert.equal(ride.origin.city.name, "Mumbai");
  assert.equal(ride.destination.city.name, "Pune");
  assert.equal(ride.origin.timestamp.slice(0, 10), "2026-12-04");
  assert.equal(ride.available_seats, 4);
  assert.deepEqual(await rides.getById(ride.id), ride);
  assert.equal(await rides.getById("mumbai-pune-2026-12-04-5"), null);
});

test("fare sorting is numeric and INR formatting retains paise", async () => {
  const { items } = await createDemoRideReader(today).search({
    origin_city_id: "pune",
    destination_city_id: "mumbai",
    passengers: 1,
    sort: "price",
  });
  assert.deepEqual(
    items.map((ride) => ride.price_per_seat.amount_minor),
    [39900, 42900, 46900],
  );
  assert.equal(formatPrice(39950), "₹399.5");
});

test("advanced filters survive sorting and reject invalid combinations", () => {
  const { input, invalid } = parseSearch(
    {
      origin_city_id: "pune",
      via_city_id: "delhi",
      max_price: "39900",
      after_hour: "0",
    },
    today,
    cityIds,
  );
  assert.equal(invalid, false);
  assert.equal(input.max_price, 39900);
  assert.match(searchHref({ ...input, sort: "price" }), /after_hour=0/);
  assert.equal(
    parseSearch({ origin_city_id: "pune", via_city_id: "pune" }, today, cityIds)
      .invalid,
    true,
  );
  assert.equal(parseSearch({ after_hour: "24" }, today, cityIds).invalid, true);
});
