# API contracts

The development server exposes FastAPI’s OpenAPI schema at `/openapi.json` and its explorer at `/docs`. Browser production traffic uses the site origin. HTTP paths for the platform start with `/api/v1`.

## Available now

| Method and path | Response |
| --- | --- |
| `GET /api/health` | Next.js liveness. `200 {"status":"ok","service":"chalsaath-web"}`. |
| `GET /api/v1/health/live` | FastAPI liveness. `200 {"status":"ok","service":"chalsaath-api"}`. |
| `GET /api/v1/health/ready` | `200` with `{"status":"ready","checks":{"postgres":true,"redis":true}}` if PostGIS and Redis respond. Otherwise `503` with status `unavailable` and the current check flags. |
| `WS /ws/health` | Upgrades when the request sends a configured `Origin`. Emits the API liveness JSON once, then closes with code 1000. Unknown or absent origins are rejected before upgrade. |

## Planned marketplace HTTP

The demo uses a local TypeScript adapter, so these paths are integration contracts. Use snake_case JSON keys and stable opaque IDs. Use offset-aware RFC 3339 for timestamps, calendar dates in Asia/Kolkata for searches, and `{"amount_minor":39900,"currency":"INR"}` for money. Paginated read responses use `{"items":[],"next_cursor":null}`. Use `application/problem+json` for errors with `status`, `code`, `detail`, and `request_id`.

| Method and path | Access and request | Success |
| --- | --- | --- |
| `POST /auth/register` | Public. `{display_name,email,password}`. | `201`, account summary. |
| `POST /auth/login` | Public. `{email,password}`. | `200`, account summary and secure HttpOnly session cookie. |
| `POST /auth/logout` | Session. | `204`, session revoked. |
| `GET /me` | Session. | `200`, profile, capabilities and verification state. |
| `GET /cities` | Public. `q`, optional `cursor`. | `200`, city references with `id`, `name`, `region`. |
| `GET /rides` | Public. `origin_city_id`, `destination_city_id`, `departure_date`, `passengers` (1 to 4), `sort` (`departure` or `price`), optional `cursor`. | `200`, ride search page. |
| `GET /rides/{ride_id}` | Public. | `200`, ride summary plus `vehicle`, `luggage` and `note`. |
| `POST /rides` | Eligible driver. `{vehicle_id,stops,total_seats,price_per_seat}`. Stops carry `city_id`, location and timestamp. | `201`, published ride. |
| `GET /me/rides` | Session. Driver’s rides. | `200`, paginated rides. |
| `POST /rides/{ride_id}/bookings` | Passenger. `Idempotency-Key` and `{boarding_stop_id,arrival_stop_id,seats}`. | `201`, held booking with price and expiry. |
| `GET /me/bookings` | Session. Passenger’s bookings. | `200`, paginated bookings. |
| `POST /bookings/{booking_id}/cancel` | Booking owner. `Idempotency-Key`. | `200`, cancellation state. |
| `POST /bookings/{booking_id}/payment-order` | Booking owner. `Idempotency-Key`. | `201`, Razorpay order ID and Checkout public fields. |
| `POST /me/verifications` | Session. | `201`, identity flow reference for the user. |
| `POST /webhooks/razorpay` and `POST /webhooks/hyperverge` | Provider-authenticated event. Validate the signature against the raw body before parsing. | `204` after a durable write or duplicate detection. |

A ride summary contains `id`, `origin`, `destination`, `driver`, `available_seats` and `price_per_seat`. Each endpoint location includes a `city` reference, a public `meeting_point` and a `timestamp`. A driver summary includes `display_name`, `identity_verified`, `rating` and `review_count`. The backend derives the driver identity, seat price, allowed state transitions and final payment status from trusted state. Return `422` for invalid inputs, `401` for missing authentication, `403` for denied actions, `404` for absent or concealed resources, and `409` for exhausted capacity or state conflicts.

## Planned WebSocket events

`WS /ws/v1/me` uses the web session, enforces allowed origins, and sends events scoped to resources the session may read. Use envelopes such as `{"id":"event-id","type":"booking.updated","occurred_at":"2026-12-03T11:30:00Z","resource_id":"booking-id"}`. After reconnecting, clients retrieve the current resource state over HTTP. Redis fan-out can deliver notifications to multiple API instances.
