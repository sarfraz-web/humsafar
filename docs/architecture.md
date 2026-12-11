# Architecture

ChalSaath serves Indian intercity journeys where drivers offer spare seats on a planned trip. Local cab and bike services can reuse accounts and location references later. Their dispatch, pricing and availability would have separate models.

## Runtime and ownership

Next.js App Router hosts the public pages and account layouts. The frontend uses TypeScript, Tailwind CSS, source-owned shadcn/ui primitives, Lucide and Framer Motion. Server Components render route and dashboard data. Client Components handle input, navigation, accordion state and motion. The frontend preview implements a typed `RideReader` using synthetic fixtures.

FastAPI is one modular monolith and one deployment artifact. HTTP and WebSocket entry points call module-owned use cases. SQLAlchemy and Pydantic handle persistence and transport at the module boundary. Alembic manages schema changes and runs as a release task from the API image. PostgreSQL/PostGIS holds durable transactional and geospatial state. Redis is used for transient fan-out, shared rate-limit counters and caches.

| Module | Owns |
| --- | --- |
| Accounts | Users, profiles, authenticated sessions and ownership checks |
| Trust | Driver verification state and provider references through a HyperVerge adapter |
| Ride Supply | Driver vehicles, intercity ride publication, stops and seat inventory |
| Discovery | Read-side route and date search over PostGIS, backed by Google Maps geocoding and directions |
| Bookings | Seat holds, confirmations, cancellations and the passenger trip list |
| Payments | Razorpay order and refund state, provider-event deduplication and reconciliation |
| Realtime | Authenticated subscriptions and Redis distribution of durable booking and ride events |

The current backend owns health probes, configuration and the PostGIS bootstrap migration. The domain modules below are planned boundaries.

## Visual system

The frontend defines semantic Tailwind tokens in `frontend/src/app/globals.css`. The primary green is `#16A34A`, the foreground is `#052E16`, and the page background is `#F0FDF4`. White text on solid actions and small green text on pale surfaces use the darker `primary-strong` token. Manrope handles headings and Inter handles body text and controls. Both fonts are bundled locally.

Use the shared button, accordion and skeleton primitives for interaction states. Keep fields visibly labeled and provide accessible names for icon actions. Use the shared motion wrapper for small scroll reveals and respect the operating system’s reduced-motion setting.

## Data model

```mermaid
erDiagram
    USER ||--|| PROFILE : has
    USER ||--o{ SESSION : opens
    USER ||--o{ IDENTITY_CHECK : submits
    USER ||--o{ VEHICLE : owns
    USER ||--o{ RIDE : drives
    VEHICLE ||--o{ RIDE : used_by
    RIDE ||--|{ RIDE_STOP : contains
    CITY ||--o{ RIDE_STOP : locates
    RIDE ||--|| RIDE_INVENTORY : offers
    RIDE ||--o{ BOOKING : reserves
    RIDE_STOP ||--o{ BOOKING : boards_at
    RIDE_STOP ||--o{ BOOKING : alights_at
    USER ||--o{ BOOKING : places
    BOOKING ||--o{ PAYMENT_ATTEMPT : pays_with
    PAYMENT_ATTEMPT ||--o{ REFUND : refunds
```

- Use UUID keys for internal identities, unique normalized account identifiers and offset-aware `timestamptz` values. Store timestamps in UTC and display departures in Asia/Kolkata.
- `city` has a canonical geo reference and aliases. `ride_stop` has a city FK, scheduled time, route position and `geography(Point, 4326)`. A ride stores `geometry(LineString, 4326)`, departure time and lifecycle state. Add GiST indexes for spatial search and B-tree indexes for departure, status and deterministic keyset pagination.
- Require distinct origin and destination cities, a vehicle owned by the driver, and at least two ordered stops. A booking’s boarding and arrival stops must both belong to its ride and preserve their order. Start with whole-ride seat inventory even when the ride has intermediate stops.
- Keep inventory, reservation changes and the outbox event in one PostgreSQL transaction. Lock the inventory row when admitting a hold. Persist the expiry and release it transactionally. Apply each captured payment once. Send late captures for expired holds to reconciliation and refund review.
- Store per-seat prices and booked fare snapshots in integer paise with an ISO 4217 currency. Store provider events with a unique provider and event ID. Use an outbox relay after commit to publish events to Redis. Consumers can recover from dropped or duplicated messages by reading the current resource state.
- Store only verification state and provider references. Build adapters around documented Razorpay, HyperVerge and Google Maps contracts, keep credentials server-side and use sandbox or test environments first. [Razorpay webhooks](https://razorpay.com/docs/webhooks/validate-test/) · [HyperVerge docs](https://docs.hyperverge.co/) · [Google Maps Routes API](https://developers.google.com/maps/documentation/routes/overview)

## Deployment and security

Place Next.js and FastAPI behind TLS ingress and use path routing for `/api/v1` and `/ws`. Enforce session, resource ownership, origin checks, CSRF protection for cookie-authenticated mutations and rate limits at the server boundary. Keep dependency checks private in production ingress. Log request IDs, duration and redacted failures. Set connection and provider timeouts and restrict background retries to bounded, idempotent operations. Grant migration and runtime roles independently and manage backups, restoration tests, production secrets and Redis authentication through the deployment platform.
