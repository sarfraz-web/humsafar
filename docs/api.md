# API contracts

FastAPI serves /api/v1. Development OpenAPI is available at /openapi.json and /docs. Next.js serves GET /api/health and proxies the browser POST actions below on the same origin. Server Components read directly from FastAPI. Send JSON and an allowed Origin for browser mutations. Only provider webhooks are exempt from the origin check. Session cookies are HttpOnly, SameSite=Lax, Secure in production and valid for seven days.

| Method and path relative to /api/v1 | Contract |
| --- | --- |
| GET /health/live and /health/ready | Liveness and SQLite readiness in local development, PostgreSQL/PostGIS plus Redis readiness for deployment. Readiness returns 503 on failure. |
| GET /auth/otp/mode | Returns local and sandbox booleans to the Next.js server. No recipient or provider credentials. |
| POST /auth/otp/start | Send phone as ten digits or +91 followed by ten digits and purpose register, login, link or recover. Link requires a current session. Recover requires the legacy email and proof (previous password, or operator code with support=true). The server binds the ticket to the original account. Returns ticket and expires_in. Only local synthetic challenges include test_code. |
| POST /auth/otp/confirm | Send ticket and six-digit code. Registration also requires display_name and a beta invitation in production. Success rotates the current session and returns the account profile. Five checks exhaust a code. Recovery invalidates older sessions and the previous password. A rejected recovery proof returns 403, an invalid or expired OTP returns 401, and a number already linked elsewhere returns 409 after verification. |
| POST /auth/logout | Revoke the current session and return 204. |
| GET /me | Account id, display_name, verified, demo and identity. Identity includes mode, state and, for hosted checks, the owner's opaque reference and active expiry. |
| POST /me/verifications | Local simulation or designated HyperVerge test onboarding. Returns 201 with a one-time response containing url, reference, state and demo for hosted tests. Returns 409 during an active check. Production returns 403 and uses the coordinator procedure. |
| GET /cities | With q of 2 to 80 characters, looks up Indian populated places through Open-Meteo. Returns items, unavailable and next_cursor. Without q, returns known references with active flags for upcoming rides. |
| GET /routes | First three distinct bookable intercity routes ordered by departure. Includes origin, destination, earliest available departure_date in India, available seats and minimum price_minor in INR on that day. Excludes departures outside the search window. |
| GET /rides | Optional origin_city_id, destination_city_id, departure_date (YYYY-MM-DD, defaults to tomorrow IST), passengers (1–4), sort (departure or price) and numeric cursor. Returns up to 50 items and next_cursor. |
| POST /rides | Verified driver only. See example below. Returns 201. |
| GET /rides/{id} | Upcoming active ride including driver, endpoints, vehicle, luggage, note, price_per_seat, total_seats and available_seats. The action field is login, manage, booking, reserve or unavailable according to the current session. Booking authorization remains server-side. |
| GET /me/rides and /me/bookings | Session-owned items with next_cursor null. Bookings include the ride, state, seats, total and expires. |
| POST /rides/{id}/cancel | Driver only, before departure without active reservations. |
| POST /rides/{id}/bookings | Session, Idempotency-Key (8–100 characters), JSON seats (1–4). Returns 201. Same key and payload return the same reservation. |
| POST /bookings/{id}/payment-order | Owner only. Creates or reuses a held local_sandbox or razorpay_test order. Does not confirm a seat. |
| POST /bookings/{id}/payment-result | Owner only. Local takes outcome success or declined. Razorpay requires razorpay_order_id, razorpay_payment_id and razorpay_signature. The API checks the stored order, signature, provider capture, fare and currency. |
| POST /bookings/{id}/payment-status | Owner only. Checks the test order with Razorpay, including completed refunds. No public webhook URL needed. |
| POST /rides/{id}/estimate | Requires a session and configured Google Routes key. Returns meters and seconds. Ten requests per account per hour. |
| POST /bookings/{id}/cancel | Owner only. Releases inventory. Local confirmed bookings return refunded. Razorpay test captures request a refund of the amount paid minus the accepted fee. Unresolved cases enter refund_pending. |
| POST /webhooks/razorpay | Raw body with X-Razorpay-Signature. Handles payment.captured and refund.processed. Returns 204 on success or acknowledged duplicate. |

## Ride example

Use future RFC 3339 timestamps with offsets. Departure must be within 30 days and arrival within 48 hours of departure. Prices are per seat in INR paise from 100 to 1000000. The service derives the driver and currency. Replace example dates before use.

```json
{
  "origin": {"city_id":"pune","meeting_point":"Swargate","timestamp":"2027-01-03T08:00:00+05:30"},
  "destination": {"city_id":"mumbai","meeting_point":"Dadar","timestamp":"2027-01-03T12:00:00+05:30"},
  "model":"Example SUV", "color":"Silver", "luggage":"One small bag",
  "note":"Meet at the main entrance", "total_seats":3, "price_minor":39900
}
```

Marketplace validation and domain errors use application/problem+json with status, code, detail and request_id. Handling includes 401 for missing sessions, 403 for disallowed actions, 404 for hidden resources, 409 for conflicts, 422 for invalid input and 429 for throttled authentication.

WS /ws/health checks configured origins. Visible dashboards subscribe to the session-bound event stream and reconcile once a minute and when returning to the tab. They fall back to a 15-second refresh when disconnected.

## Profiles, trips and moderation

All paths below are relative to /api/v1. Use a session for member actions. The browser POST proxy allows only specific paths. The backend verifies the caller and checks ownership independently.

| Route | Contract |
| --- | --- |
| GET /me/settings | Avatar preset, bio, verified flags, delivery modes, payment_mode, saved vehicles and moderator flag. |
| POST /me/profile | display_name, bio, discoverable and avatar (car, leaf, mountain or sun). Public bios and preset avatars require opt-in. |
| POST /me/vehicles | model, color and luggage. The same owner, model and colour update the allowance. |
| POST /me/vehicles/{id}/remove | Removes a saved vehicle for its owner. Published snapshots stay unchanged. |
| GET /me/inbox | Participant-only threads with pickup, dropoff, arrival, the caller's report_status (open, resolved or null), last 50 messages, latest 30 notifications, total unread count and opaque revision. |
| GET /me/events | Authenticated server-sent events. Emits the current inbox revision on connect and when changed. An expired session emits an expired event and closes. The browser reconnects after normal closure. No message bodies in events. |
| POST /me/read | Marks the caller's notifications read. |
| POST /bookings/{id}/interact | Participants only. action message or report takes text (1–500 characters). rate takes score 1–5 once after completing a boarded trip. Include optional review text. typing and seen update participant-specific status. block and unblock affect communication and new bookings. |
| GET /admin | Moderator only. Counts, unresolved reports, eligible completed trips. |
| POST /admin/resolve/{id} | Moderator resolves a report and notifies the reporter. |
| GET /me/payouts | Latest 100 confirmed sandbox bookings for the signed-in driver. Includes booking id, route, arrival, amount in paise, currency, status (upcoming, review, ready or recorded) and nullable recorded timestamp. Empty in production. |
| POST /admin/settle/{id} | Moderator records one simulated payout per completed confirmed booking with a successful capture, no payment review and no outstanding dispute. Disabled in production. |

Ride publication accepts an optional via array containing up to three additional stops in the same format as the endpoints. All cities must be distinct and stops strictly ordered by timestamp. GET /rides additionally accepts via_city_id, after_hour (0–23 IST) and max_price (paise per seat). Omit first_leg and last_leg to reserve the entire journey. Directions and meeting point links open Google Maps externally.

## Trip operations and member controls

These additions use the same session, origin, transaction and error conventions.

| Route under /api/v1 | Rules |
| --- | --- |
| POST /rides | Optional approval, verified_only, preferences and repeat_weeks (0 to 4 additional weekly journeys). All departures must be within 30 days. The series commits together. |
| GET /rides | With both cities, search includes intermediate pickups on the requested IST date. A matching item includes the segment price and availability. The segment string contains the zero-based stop indices separated by a hyphen when the journey is partial. |
| GET /rides/{id} | options holds all ordered stop pairs with available seat numbers and prices in paise. The profile contains the completed count, review text, opt-in preset avatar and bio. |
| POST /rides/{id}/bookings | Optional first_leg, last_leg, numbers, promo and expected_price in paise. Seats must be distinct and free across the selected legs. verified_only requires a verified mobile login. An approval request is requested until the driver accepts or rejects. All holds end by driver departure. |
| POST /rides/{id}/journey | Driver only. Send action accept or reject with booking_id. Start with start at departure. board requires booking_id and the six-digit code for new bookings. absent is permitted 15 minutes after that pickup. complete requires arrival and recorded attendance. |
| POST /rides/{id}/edit | Driver only. Send departure with offset, pickup, seats and price_minor. Pending requests and checkouts block edits. Confirmed inventory cannot be removed. Each stop shifts by the departure delta. Existing booked fare snapshots are retained. |
| GET /me/rides and /me/bookings | Driver receives a manifest without codes. Passenger receives segment, seat numbers, boarding, deadline, discount, fee and quote. The code is visible to the waiting passenger after confirmation. |
| POST /bookings/{id}/cancel | Send expected_fee equal to quote, both in paise. Omission means zero. A changed fee returns 409 before any cancellation or refund. Re-read the booking and confirm again. |
| GET and POST /me/library | Read saved routes, favourite rides, session handles and referral. Actions watch and unwatch take origin and destination. favourite, remove and revoke take target. invite issues a reusable local referral code. |
| GET /admin/operations | Moderator-only metrics, payment review, provider status, flagged overlaps or missed pickups, access state, cases and recent actions. Review flags do not automatically restrict accounts. |
| POST /admin/access | Moderator sends target account id and action suspend (24 hours), ban or restore. Restrictions revoke sessions and withdraw unbooked upcoming offers. Resolve active commitments first. |

COMMISSION_BPS (0 to 3000) and CANCELLATION_FEE_BPS (0 to 5000) default to zero and are snapshotted at publication. The fee applies to confirmed cancellations within 24 hours of driver departure. Rounding is down to integer paise. Sandbox driver earnings use the pre-discount fare minus commission. Missed pickups and unresolved reports prevent settlement.

Local sandbox offers only apply to fares of at least INR 10. RIDE10 or a different traveller's referral gives 10% up to INR 50 on an eligible first booking. THANKS redeems one credit per completed boarded referral. The server computes every discount. No real value or tax invoice is issued.

## Appeals and account review

- POST /bookings/{id}/interact accepts action appeal and a required text reason of up to 500 characters. Only the original author can reopen a resolved report once. An open appeal blocks an unrecorded settlement. It cannot reverse a previously recorded payout.
- POST /admin/escalate/{id} transfers a report to independent review. Moderators cannot decide their own cases. An escalated case or appeal must be decided by a different moderator. For a missed pickup use POST /admin/uphold/{id} or /admin/correct/{id}. Correction records boarding. Other reports use /admin/resolve/{id}.
- GET /admin/operations includes pairs of accounts with matching normalized display names and vehicle model and colour. POST /admin/pairs takes first, second and decision (dismiss, escalate or clear). Clearing an escalation requires a different moderator. A match does not change access.

## Safety, contact sharing and browser push (revision 20261228_0007)

The following endpoints are under `/api/v1`. Use the signed-in session and the same-origin mutation proxy. Never log codes, endpoints or pixels.

- `GET /me/safety` returns the caller's thumbnail and state, outstanding invitations, accepted contacts and active shared trip segments. Recipients see public meeting points and times. Booking IDs are returned only to the owner. No boarding code or payment data is shared.
- `POST /me/photo` accepts action `upload`, consent true and pixels containing base64 of exactly 128 by 128 RGB bytes in row order. Replacement returns the image to pending review. Action `delete` erases the owner's thumbnail and fingerprint. A different moderator uses `approve` or `reject` with the current revision from `GET /admin/operations`. A stale decision returns 409. Rejection removes the image and fingerprint.
- `POST /me/contact` actions `invite` and `accept` require consent. Invite returns a one-use code for 15 minutes. Accept takes the code. Either member may remove a link with action `remove` and link ID in `link`. The owner may `share` with consent or `stop` using link and booking IDs. Only active confirmed bookings are visible. These contacts receive in-app updates. This feature does not call emergency services.
- `POST /me/push` accepts `status`, `subscribe` or `unsubscribe` in action. Supply the current endpoint for status and subscribe. The response contains active and key, the public VAPID key or null. Signing keys stay on the server. A new subscription replaces the one associated with the current login.
- Admin operations include pending photos and the duplicate signal in pairs.evidence. Values are `same_photo`, `name_vehicle` and `photo_and_vehicle`. These are leads for manual review. No automatic suspension occurs.
- The driving estimate can include a Google encoded polyline alongside meters and seconds. The opt-in public road preview runs in the browser independently.

## City references and provider availability

The Next.js gateway exposes `GET /api/v1/cities?q=Chennai` to the search, via and publishing controls. The API filters provider results to India and populated-place feature codes. IDs such as `in-<GeoNames ID>` are opaque strings. Existing short IDs remain valid for saved links. A result has id, name, region, active, meeting_point and optionally district, latitude and longitude. An empty meeting_point means the driver must specify a public location. Coordinates describe the city, never the passenger.

Persisted provider references can be used in origin_city_id, destination_city_id, via_city_id, published stops and watches. Unknown IDs return 422. An unavailable provider yields unavailable=true and any local matches. A successful response with no matches has unavailable=false and an empty items array. Saved routes and favourites include origin_name and destination_name alongside the two IDs.
