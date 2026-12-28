# Architecture

HumSafar serves Indian intercity journeys where drivers offer spare seats on a planned trip. Local cab and bike services can reuse accounts and location references later. Their dispatch, pricing and availability would have separate models.

## Runtime and ownership

Next.js App Router hosts the public pages and account layouts. The frontend uses TypeScript, Tailwind CSS, source-owned shadcn/ui primitives, Lucide and Framer Motion. Server Components render route and dashboard data. Client Components handle input, navigation, accordion state and motion. Server Components call FastAPI through API_ORIGIN. An allowlisted Next.js POST handler forwards JSON, Origin, the session cookie and retry keys. A single GET proxy streams /me/events for authenticated dashboards. City options and public meeting suggestions come from FastAPI. Homepage route cards use the same remaining-seat rules as search. Synthetic ride fixtures remain for unit tests.

FastAPI is one modular monolith and one deployment artifact. HTTP and WebSocket entry points call module-owned use cases. SQLAlchemy and Pydantic handle persistence and transport at the module boundary. Alembic manages schema changes and runs as a release task from the API image. PostgreSQL/PostGIS holds durable transactional and geospatial state. Redis currently holds authentication throttles.

| Module | Owns |
| --- | --- |
| Accounts | Users, profiles, authenticated sessions and ownership checks |
| Trust | Driver verification state and provider references through a HyperVerge adapter |
| Ride Supply | Driver vehicles, intercity ride publication, stops and seat inventory |
| Discovery | Read-side route and date search over PostGIS, backed by Google Maps geocoding and directions |
| Bookings | Seat holds, confirmations, cancellations and the passenger trip list |
| Payments | Razorpay order and refund state, provider-event deduplication and reconciliation |
| Realtime | Authenticated subscriptions and Redis distribution of durable booking and ride events |

## Implemented scope

The module table and diagram describe the target architecture. Revision 20261228_0003 extends marketplace records with profiles, saved vehicles, waypoints, challenges, participant-only messages, notifications, blocks, reports, reviews and simulated settlements. Revision 20261228_0004 adds driver checks scoped to the test tenant, workflow and designated account. Driver badges and publishing use the same approval rule. The local launcher uses SQLite WAL with immediate write transactions. PostgreSQL remains the deployment target. A ride embeds its two public endpoints and vehicle snapshot. Indian cities come from a fixed catalogue. Google Maps directions use an external URL. Production driver approval is operator-mediated. See the beta runbook.

The API opens one SQLAlchemy transaction per request. A reservation locks the ride with an update, then computes remaining capacity in a fresh READ COMMITTED statement. Confirmed bookings and unexpired holds count against capacity. Approval requests hold seats for up to 30 minutes. Instant and accepted checkouts have up to ten minutes. All windows end by driver departure. No counter or background expiry job is needed. A unique rider and request key binds retry attempts to the original payload. Payment and cancellation serialize on the booking. Signed capture events deduplicate by payment ID and mismatches enter manual review. Visible dashboards consume server-sent inbox revision events. The server checks the session and latest notice every two seconds in short read transactions, with a one-minute stream lifetime. Events contain no message text. Clients pause when hidden, refresh on return and use periodic reconciliation for changes without notices.

Revision 20261228_0005 adds trip state, inventory by stop pair and seat number, review text, reading and typing state, saved routes, favourites, referral records, session controls, restrictions and audit events. Old bookings without seat numbers reserve capacity along the full route. New bookings have ordered start and end stop indices. Adjacent segments may reuse a seat. Fares use differences of cumulative integer paise allocations, which preserves the full fare when it does not divide evenly. A matching publication writes notices for supported stop pairs in the same transaction.

The Android app renders the web application in a restricted WebView. The service worker attempts network navigation and falls back to a static offline page. Session responses stay out of Cache Storage. An opt-in local itinerary contains the route, public meeting points and schedule. The offline page checks expiry on open. Signing out or cancelling from the browser clears the saved itinerary. Changes made on another device can leave the copy stale.

Spatial indexing, general provider verification, live refunds, background notification delivery and Redis event fan-out remain future work.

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
- Require distinct origin and destination cities, a vehicle owned by the driver, and at least two ordered stops. A booking’s boarding and arrival stops must both belong to its ride and preserve their order. Check each selected seat against bookings for overlapping legs.
- Keep inventory, reservation changes and the outbox event in one PostgreSQL transaction. Lock the inventory row when admitting a hold. Persist the expiry and release it transactionally. Apply each captured payment once. Send late captures for expired holds to reconciliation and refund review.
- Store per-seat prices and booked fare snapshots in integer paise with an ISO 4217 currency. Store provider events with a unique provider and event ID. Use an outbox relay after commit to publish events to Redis. Consumers can recover from dropped or duplicated messages by reading the current resource state.
- Store only verification state and provider references. Build adapters around documented Razorpay, HyperVerge and Google Maps contracts, keep credentials server-side and use sandbox or test environments first. [Razorpay webhooks](https://razorpay.com/docs/webhooks/validate-test/) · [HyperVerge docs](https://docs.hyperverge.co/) · [Google Maps Routes API](https://developers.google.com/maps/documentation/routes/overview)

## Deployment and security

Place Next.js and FastAPI behind TLS ingress and use path routing for `/api/v1` and `/ws`. Enforce session, resource ownership, origin checks, CSRF protection for cookie-authenticated mutations and rate limits at the server boundary. Keep dependency checks private in production ingress. Log request IDs, duration and redacted failures. Set connection and provider timeouts and restrict background retries to bounded, idempotent operations. Grant migration and runtime roles independently and manage backups, restoration tests, production secrets and Redis authentication through the deployment platform.

## Moderation records

Revision 20261228_0006 retains the report, appeal text and latest decision with existing activity events for decision history. The API checks moderator independence in the transaction. Matching account names and vehicle descriptions are review hints only. Account restriction remains a separate action. No provider documents are collected.

## Local safety and discovery

The browser crops JPEG, PNG or WebP input up to 4 MB to a 128 px square. The API creates a fresh PNG from bounded RGB data. The original file and metadata stay on the device. Public display requires both approval and profile visibility. Duplicate checks compare exact approved thumbnails and normalized name plus vehicle. They do not identify faces. A different moderator must clear an escalation. Removing a photo preserves only the case signal, identifiers and decision history. A changed signal can trigger a new review.

The hourly cleanup retains open escalations. It removes closed duplicate reviews and associated case activity after 90 days, pending or rejected photo rows after 30 days, expired invitations, expired session push bindings and obsolete trip links. Accepted links last until removal. The dashboard enforces segment arrival and blocking at read time. These are development defaults. Backup copies require a separate retention policy.

Location permission is requested on demand. High-accuracy coordinates rank 18 public landmarks in six supported cities on the device. The 80 km search radius bounds suggestions. The road preview uses the listed landmark or a displayed city fallback when custom text has no match. It sends public landmark coordinates to OSRM and requests OpenStreetMap tiles after a click. The providers see the browser IP. ETA uses scheduled departure plus routing duration, without live traffic. Validate provider capacity and terms before public rollout.

English, Hindi and Marathi UI copy uses a client catalogue and the saved locale. Personal names, free-form messages and user-entered meeting points remain as submitted. The offline page and generic browser alert use the saved language. No itinerary is embedded in push payloads.

## City search and inventory (revision 20261228_0008)

The browser debounces city text and cancels superseded lookups. FastAPI calls [Open-Meteo Geocoding](https://open-meteo.com/en/docs/geocoding-api) with countryCode IN. The service uses GeoNames data. No coordinates, device cookies or account details are forwarded. Successful provider searches are memoized for up to 15 minutes. The city_cache table retains validated references so saved routes, alerts and ride details survive restarts. Only existing landmark suggestions use legacy IDs. For other cities drivers type the meeting point and maps show an approximate city centre. Review provider terms and capacity before commercial rollout.

The default development launcher no longer seeds rides. Ordinary discovery excludes the old demo account and legacy browser-test UUID mailboxes named Example Driver. Tests can still use isolated SQLite fixtures. Run `python infrastructure/journey-check.py --approval` after building the web app with Playwright available to exercise both browser suites on temporary SQLite. The test harness does not require external geocoding or live payments.

## Mobile authentication (revision 20261228_0009)

A verified number maps to exactly one account through mobile_logins. mobile_codes binds a hashed ticket to one mobile, purpose and optional account. Verification decrements the attempt count inside the transaction and consumes a successful challenge before committing a new session. Local synthetic numbers and SMS numbers use distinct namespaces. Registration keeps the production beta invitation rule. The old non-null email and password fields hold an internal alias and a disabled credential marker for new accounts.

Existing accounts retain their sessions, rides and history. A signed-in member without a mobile binding must link a number on their dashboard before signing out. An old phone verification flag cannot establish number ownership. Signed-out members without a binding can prove ownership with their previous password or a support code before verifying a new mobile number. Moderators require operator review. The recovery ticket expires within five minutes and cannot outlive the support code. The transaction checks eligibility again, clears previous sessions and recovery challenges, disables the old password and binds the new mobile to the original account. Do not merge accounts by display name. The previous email and password and recovery handlers are available only to the isolated test application.
