export interface RideSearchRequest {
  origin_city_id?: string;
  destination_city_id?: string;
  departure_date?: string;
  passengers: number;
  via_city_id?: string;
  after_hour?: number;
  max_price?: number;
  sort: "departure" | "price";
}

export interface City {
  id: string;
  name: string;
  region: string;
  district?: string;
  latitude?: number;
  longitude?: number;
  active?: boolean;
}

export type CityOption = City & { meeting_point: string };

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
  segment?: string;
  id: string;
  origin: LocationSummary;
  destination: LocationSummary;
  driver: PublicDriver;
  available_seats: number;
  price_per_seat: Money;
}

export type Leg = {
  first: number;
  last: number;
  origin: string;
  destination: string;
  price: number;
  available: number[];
};
export interface RideDetails extends RideSummary {
  offers_enabled?: boolean;
  favourite?: boolean;
  profile?: {
    photo?: string | null;
    completed: number;
    bio: string;
    avatar: string | null;
    reviews: { comment: string; score: number }[];
  };
  phase?: "scheduled" | "started" | "completed";
  preferences?: string;
  fee_bps?: number;
  verified_only?: boolean;
  approval?: boolean;
  options?: Leg[];
  manifest?: {
    id: string;
    name: string;
    status: string;
    route: string;
    code_required: boolean;
    numbers: string;
    seats: number;
  }[];
  action?: "login" | "manage" | "booking" | "reserve" | "unavailable";
  via?: LocationSummary[];
  estimates_enabled?: boolean;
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
