export interface RideSearchRequest {
  origin_city_id?: string;
  destination_city_id?: string;
  departure_date?: string;
  passengers: number;
  sort: "departure" | "price";
}

export interface City {
  id: string;
  name: string;
  region: string;
}

export interface Money {
  amount_minor: number;
  currency: "INR";
}

export interface LocationSummary {
  city: City;
  meeting_point: string;
  timestamp: string;
}

export interface PublicDriver {
  display_name: string;
  identity_verified: boolean;
  rating: number | null;
  review_count: number;
}

export interface RideSummary {
  id: string;
  origin: LocationSummary;
  destination: LocationSummary;
  driver: PublicDriver;
  available_seats: number;
  price_per_seat: Money;
}

export interface RideDetails extends RideSummary {
  vehicle: { model: string; color: string };
  luggage: string;
  note: string;
}

export interface RideSearchResponse {
  items: RideSummary[];
  next_cursor: string | null;
}

export interface ApiProblem {
  status: number;
  code: string;
  detail: string;
  request_id: string;
}

export interface RideReader {
  search(input: RideSearchRequest): Promise<RideSearchResponse>;
  getById(id: string): Promise<RideDetails | null>;
}
