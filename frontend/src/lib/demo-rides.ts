import type { City, RideDetails, RideReader } from "./api-types";
import {
  addDays,
  demoWindowDays,
  isCalendarDate,
  todayInIndia,
} from "./search";

export const places = {
  pune: {
    name: "Pune",
    region: "Maharashtra",
    meetingPoint: "Swargate bus stand",
  },
  mumbai: {
    name: "Mumbai",
    region: "Maharashtra",
    meetingPoint: "Dadar TT Circle",
  },
  bengaluru: {
    name: "Bengaluru",
    region: "Karnataka",
    meetingPoint: "Silk Board junction",
  },
  mysuru: {
    name: "Mysuru",
    region: "Karnataka",
    meetingPoint: "Suburban bus stand",
  },
  delhi: {
    name: "Delhi",
    region: "Delhi NCR",
    meetingPoint: "Dhaula Kuan metro station",
  },
  jaipur: {
    name: "Jaipur",
    region: "Rajasthan",
    meetingPoint: "Sindhi Camp bus stand",
  },
} as const;

type CityId = keyof typeof places;
export const cities: City[] = Object.entries(places).map(
  ([id, { name, region }]) => ({ id, name, region }),
);
export const cityIds = new Set(cities.map(({ id }) => id));

export const popularRoutes = [
  {
    origin: "pune",
    destination: "mumbai",
    distance: "150 km",
    price: 39900,
    landscape: "hills",
  },
  {
    origin: "bengaluru",
    destination: "mysuru",
    distance: "145 km",
    price: 29900,
    landscape: "sun",
  },
  {
    origin: "delhi",
    destination: "jaipur",
    distance: "275 km",
    price: 54900,
    landscape: "landmark",
  },
] as const;

const departures = [
  {
    time: "07:30",
    extra: 0,
    seats: 3,
    driver: "Aarav K.",
    rating: 4.9,
    reviews: 28,
    verified: true,
    car: "Maruti Suzuki Brezza",
    color: "Silver",
  },
  {
    time: "12:15",
    extra: 7000,
    seats: 2,
    driver: "Meera S.",
    rating: 4.8,
    reviews: 19,
    verified: true,
    car: "Tata Nexon",
    color: "White",
  },
  {
    time: "16:00",
    extra: 3000,
    seats: 4,
    driver: "Kabir R.",
    rating: null,
    reviews: 0,
    verified: false,
    car: "Hyundai Venue",
    color: "Blue",
  },
] as const;

function location(cityId: CityId, timestamp: string) {
  const { name, region, meetingPoint } = places[cityId];
  return {
    city: { id: cityId, name, region },
    meeting_point: meetingPoint,
    timestamp,
  };
}

function makeRides(date: string): RideDetails[] {
  return popularRoutes.flatMap((route, routeIndex) => {
    const directions = [
      [route.origin, route.destination],
      [route.destination, route.origin],
    ] as const;
    return directions.flatMap(([origin, destination]) =>
      departures.map((departure, index) => {
        const starts = `${date}T${departure.time}:00+05:30`;
        const durationMinutes = [185, 170, 275][routeIndex];
        return {
          id: `${origin}-${destination}-${date}-${index + 1}`,
          origin: location(origin, starts),
          destination: location(
            destination,
            new Date(
              Date.parse(starts) + durationMinutes * 60_000,
            ).toISOString(),
          ),
          driver: {
            display_name: departure.driver,
            identity_verified: departure.verified,
            rating: departure.rating,
            review_count: departure.reviews,
          },
          available_seats: departure.seats,
          price_per_seat: {
            amount_minor: route.price + departure.extra,
            currency: "INR" as const,
          },
          vehicle: { model: departure.car, color: departure.color },
          luggage: "One small bag per passenger",
          note: "Please reach the pickup point ten minutes before departure.",
        };
      }),
    );
  });
}

export function createDemoRideReader(today = todayInIndia()): RideReader {
  return {
    async search(input) {
      const date = input.departure_date || addDays(today, 1);
      if (
        !isCalendarDate(date) ||
        date < today ||
        date > addDays(today, demoWindowDays)
      ) {
        return { items: [], next_cursor: null };
      }
      const items = makeRides(date)
        .filter(
          (ride) =>
            (!input.origin_city_id ||
              ride.origin.city.id === input.origin_city_id) &&
            (!input.destination_city_id ||
              ride.destination.city.id === input.destination_city_id) &&
            ride.available_seats >= input.passengers,
        )
        .sort((left, right) =>
          input.sort === "price"
            ? left.price_per_seat.amount_minor -
              right.price_per_seat.amount_minor
            : Date.parse(left.origin.timestamp) -
              Date.parse(right.origin.timestamp),
        );
      return { items, next_cursor: null };
    },
    async getById(id) {
      const date = /^[a-z]+-[a-z]+-(\d{4}-\d{2}-\d{2})-[1-3]$/.exec(id)?.[1];
      if (
        !date ||
        !isCalendarDate(date) ||
        date < today ||
        date > addDays(today, demoWindowDays)
      )
        return null;
      return makeRides(date).find((ride) => ride.id === id) ?? null;
    },
  };
}
