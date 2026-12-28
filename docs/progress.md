# Progress

## 28 December 2026 - Responsive ride search and navigation

- Adapted the Uber India layout to HumSafar with a monochrome header, stacked city selectors, desktop photo panel, illustrated trip shortcuts, compact OTP screens and consistent shared buttons. Upcoming routes retain a working empty state.
- Frontend formatting, lint, strict types, 16 tests, production build and standalone staging passed. Chrome checked layouts from 320 to 1440 pixels, English, Hindi, Marathi, reduced motion, signup contrast in both themes, keyboard focus, dialog transitions and all three shortcuts.
- OTP registration, login and driver redirects passed on the SQLite development server. Both isolated Chrome journeys passed including recovery, city selection, passenger approval, sandbox checkout, trip completion, appeals and payouts. No backend or payment configuration changed.

## 28 December 2026 - Twilio Verify and legacy account recovery

- Added recovery through the original password or an operator-issued code followed by mobile verification. Recovery keeps the account ID and revokes earlier sessions. The login page uses backend delivery settings and includes Hindi and Marathi recovery labels.
- Ruff passed. The full backend run passed 42 tests with one PostgreSQL skip. After additional provider and recovery cases, all nine focused tests passed. Mocked Twilio requests covered the destination, verification SID, form encoding, provider limits and outages. Live SMS awaits credentials and a consenting test recipient.
- Frontend formatting, lint, strict types, 16 tests, build and standalone staging passed. Chrome verified OTP signup and login against the running SQLite app. Isolated browser journeys passed including support recovery, passenger approval, checkout, trip completion and moderation. Development remains on SQLite with local sandbox payments and no Docker.

## 28 December 2026 - Mobile OTP accounts

- Replaced signup and login with mobile verification and updated booking eligibility, role redirects, profile completion and the Next.js mutation gateway. Added mobile linking for existing sessions and disabled password endpoints outside the isolated test environment.
- Verified SQLite schema 9 backup restoration, offline SQL for upgrade and downgrade, Ruff, 39 passing backend tests and one PostgreSQL skip. A subsequent focused run passed three OTP tests including the new mocked SMS provider check. No live SMS was sent.
- Web format, lint, typecheck, 16 tests, production build and standalone staging passed. Mobile Chrome verified registration, wrong-code rejection, login, logout and driver redirect. Both isolated browser journeys passed, including passenger approval, checkout and moderation.

## 28 December 2026 - Frontend copy and motion

- Removed repeated demo wording and banners. A compact Sandbox badge and focused test-data guidance remain in development. Kept API fields and payment mode unchanged.
- Added route fades, staggered entrances, mobile menu and dialog transitions, interactive controls and reduced-motion support. Closing dialogs become inert immediately to prevent overlap during rapid city selection.
- Frontend format, typecheck, lint, 16 tests, production build and standalone staging passed. Chrome passed animated mobile and reduced-motion desktop checks, rapid picker switching, focus, account copy, booking approval and four-role journeys with isolated SQLite and sandbox checkout.

## 28 December 2026 - Provider-backed city selection

- Connected the Next.js origin, destination, via, nearby search and publishing controls to FastAPI city lookup. The server calls Open-Meteo for Indian populated places, stores validated references in schema 8 and reuses them for search, publishing, saved routes, maps and proximity. Normal development startup no longer publishes sample trips. Kept previous records intact and excluded seeded and legacy browser fixtures from discovery.
- Browser approval and four-role journeys passed in isolated SQLite, including stop selection, keyboard city selection, swapping, no results, checkout, review and settlement. On the running dev app Chrome verified the provider outage, retry, Pune to Mumbai selection, search URL and empty inventory. The provider connection was blocked in this workspace. Chennai discovery, validation and publishing were checked with a simulated response and isolated cache. Live results remain unverified.
- 37 backend tests passed with one PostgreSQL skip. Ruff, frontend formatting, strict types, lint, 16 frontend tests and production build passed. Verified schema 8 snapshot restoration, offline Alembic upgrade and downgrade SQL, web health and SQLite readiness. No Docker or live payments.


## 28 December 2026 - Priority 2 development verification

- Restarted the root npm development process without Docker. The web and API health endpoints passed with local SQLite. Verified a schema 7 snapshot by restoring into isolated storage. Generated offline PostgreSQL SQL for upgrading and reversing revision 20261228_0007. Sandbox checkout only.
- Ruff checks passed. Pytest passed 36 tests with one migrated PostgreSQL test skipped. Covered session-scoped push, VAPID signing with a simulated connection, rotation, logout, expired subscriptions, opt-in contact sharing, access denial, deletion, exact duplicate thumbnails, retained escalation after photo deletion and 89/91-day case retention checks.
- Frontend formatting, lint, type checking, 15 tests, production build and standalone staging passed. The additional Hindi and Marathi catalogue contains 544 entries. Search, safety and offline language switching were exercised in Chrome. Other localizations still need review for English fallbacks.
- The development Chrome journey passed simulated pickup and drop-off selection, local email and SMS, vehicle setup, stops, seat approval, discount, sandbox decline and success, chat, offline ticket and invoice, cancellation and logout. Fixed stale GPS readings and conflicting verification and invite field names during this run.
- The isolated standalone Chrome run passed four-role boarding and completion, landmark map fixture and fit control, photo submission, independent approval and deletion, consent and revocation, push controls with simulated subscription and API, ratings, independent dispute resolution and a single recorded settlement. Live push and routing services were not contacted.
- Rebuilt the Android debug WebView APK with the image picker and fine location option. SDK signature and alignment checks passed. Android lint still has four warnings. No attached device was available. The debug app requires the local server and ADB reverse. Browser Web Push does not provide native Android background delivery.
- Development retention defaults are 30 days for pending or rejected thumbnails and 90 days for closed duplicate reviews. Open escalations persist. See [release checks](release-checklist.md) for outstanding external validation.

## 28 December 2026 - Android APK and release follow-up

- Built the debug WebView APK directly with Android SDK Platform 36, Build Tools 36.0.0 and JDK 21. No Gradle executable was available on the shell path. Verified v2/v3 signatures, alignment, debug application ID, launcher, extracted DEX classes and navigation tests. The SDK lint run used the compiled classpath and merged source layout with min SDK 26 and target 35. Fixed the network policy error. Four warnings remain covering target API, JavaScript, backup rules and a hardcoded retry label. ADB had no device, and the AVD list was empty. The launch script correctly stopped before installation.
- Revision 20261228_0006 adds moderation decisions, one appeal per report and account-match review. Restored both version 5 and 6 snapshots in isolation. Generated offline PostgreSQL upgrade and downgrade SQL. The dev server and SQLite readiness probes passed.
- Ruff lint and format passed. Pytest passed 30 tests with one PostgreSQL skip, followed by three new passing outage tests. The gateway fixtures covered a partial refund after a timeout, amount mismatch, duplicate callbacks and no repeat issuance. Redis failure denied sign-in without leaking test credentials into responses or captured logs.
- The web build, standalone staging, formatting, typecheck, lint and 12 tests passed. Four isolated browser sessions exercised a written review, reopened dispute, failed self-review by the first moderator, independent resolution, and one simulated settlement. Also verified keyboard menu focus restoration, delayed saves, Hindi and Marathi search labels and offline copy.
- Remaining external validation and feature gaps are recorded in [the checklist](release-checklist.md). No provider calls, real payments, release signing, deployment or container runtime were used.

## 28 December 2026 - Journey controls, Android client and release checks

**Status** The local build is ready for synthetic testing. Public release remains blocked. See the [release checklist](release-checklist.md) for open work.

- Added Alembic revision 20261228_0005, startup snapshots and isolated restore checks. Restored a pre-upgrade copy of the development database at version 4 in temporary storage. Verified version 5 in the test suite. Generated the PostgreSQL upgrade SQL through head offline. No PostgreSQL operations ran.
- Implemented segment availability, numbered seats, weekly repeats, driver preferences, approval windows, boarding and missed pickups, edits, fee reconfirmation, platform discounts and commission calculations. Added contact verification controls, public profile options, reviews, saved routes, session management, moderation, audits, inbox signals, QR tickets, local itineraries, a web manifest and an Android WebView client.
- Backend Ruff lint and formatting passed. Pytest passed 28 tests and skipped the disposable PostgreSQL integration test. The suite includes 12 concurrent booking submissions for the same seat, approval expiry, cross-account authorization, mismatched cancellation quotes, contact requirements, leg pricing, referral credits, commission, charge review and backup recovery. Local Python was 3.12. CI targets 3.13.
- Frontend Prettier, strict TypeScript, ESLint, all 12 tests, the production webpack build and standalone staging passed. The QR encoder matched three independent numeric reference matrices.
- Chrome tested navigation, search, role handoffs, simulated nearby-city lookup, Hindi and Marathi controls, synthetic email and SMS codes, identity simulation, saved vehicles, publication, instant and approval flows, seat selection, discounts, payment decline and retry, chat, pickup changes, invoice download, QR display, offline navigation, cancellation cleanup, withdrawal and logout. Only the offline HTML page was in the test origin's Cache Storage.
- The standalone build passed a three-account Chrome test against temporary SQLite data. Driver start, code entry, completion, passenger review, dispute hold and moderator resolution resulted in one recorded payout and one written review. The same test covered theme, recent searches, map preview, favourite and watch removal. No emergency calls, real messages, provider documents or live transactions were used.
- Local FastAPI read sample with six concurrent clients and 48 successful responses per endpoint gave median / p95 of 21 / 49 ms for general search and 24 / 28 ms for Pune to Mumbai. This sample does not establish production capacity. Both the development web health and SQLite readiness probes passed after restart.
- JDK 21 navigation tests, Java syntax parsing and Android XML parsing passed. The machine lacks Gradle and the Android SDK. The SDK fetch was unavailable. No APK, emulator, device, signed build or external CI run was verified. The Android workflow is configured to lint, assemble and collect the debug APK.
- Verification delivery, hosted identity and payment provider acceptance need authorized tenant tests. Background push, full localization, photo moderation, device QR capture, production-grade operational reviews and other open items are listed separately. Tab alerts require the app to be open. An offline copy can be stale after changes from a different device.

## 28 December 2026 - Marketplace integration and control audit

- Replaced example route cards and frontend city fixtures with FastAPI inventory, available seats, date-specific minimum fares and public meeting point suggestions. Kept fictional-data warnings. Search retains applicable filters. Ride actions reflect session, ownership, blocking and current reservation state. Driver and ride sign-in destinations survive switching between registration and login.
- Added a private server-sent event stream for inbox changes, a bounded reconciliation interval, unread totals, pickup and arrival details in itinerary exports and report status for the author. Logout waits for active changes. HTML responses cannot be mistaken for successful saves.
- Browser exercises covered mobile navigation, FAQ, search, sorting, filters, role and booking handoffs, password recovery, email and SMS codes, publication, seat holds, sandbox decline and retry, automatic chat and booking updates, copying, download, blocking, read status, cancellation, withdrawal and vehicle removal. Verified zero remaining vehicles for the removal test in SQLite.
- In an isolated SQLite fixture, Chrome exercised rating, support, dispute submission and resolution, moderator settlement, driver payout display, mocked Maps estimates and mocked HyperVerge review and approval. No test tenant credentials were configured. External delivery, hosted checkout and provider callbacks were not contacted.
- Backend Ruff and 21 tests passed, with the PostgreSQL-only test skipped. The frontend suite includes regression tests for logout ordering and invalid save responses. Cold Next.js compilation occasionally interrupted browser navigation, so the local launcher now warms the main routes with anonymous GET requests. After a fresh npm run dev restart, both the mobile navigation and two-session browser suites passed. Frontend formatting, lint, typecheck, 11 tests, production build and standalone staging passed.

## 28 December 2026 - Trip dashboard polish

- Prioritized expiring holds and upcoming departures, then pending refunds and history. Grouped route, local time and meeting points in trip cards. Independent dashboard reads now run concurrently. Added a reduced-motion-aware loading state.
- Added a seat hold countdown, refresh on expiry and contextual cancellation and withdrawal dialogs with a safe initial focus. Improved driver test status messaging when the hosted link is no longer in memory.
- Chrome passed local email and SMS verification, profile and ride creation, the ticking timer, sandbox decline and retry, chat, mobile dark mode, keeping a booking, confirming a refund, Escape dismissal and withdrawal. Cancellation passed without a page reload. SQLite integrity and foreign key checks passed. Ruff passed, pytest passed 21 tests and skipped one PostgreSQL-only test. Frontend formatting, lint, typecheck and nine tests passed. The production build and standalone staging passed. Chrome verified hosted mock onboarding, link removal on reload, review and approval with synthetic data and checked that an unverified driver sees no numeric placeholder.

## 28 December 2026 - Hosted driver checks and sandbox payouts

- Added opt-in HyperVerge test links with account restrictions, exact hosted domain validation, expiry, retries, independent local review and a signed HumSafar relay. Driver notices, publishing and public badges follow the scoped decision. Local simulation remains active. The tenant credentials and direct callback contract are unavailable. No identity data was sent.
- Added a driver sandbox payout ledger and required an undisputed capture for simulated settlement. The server remains on SQLite, local sandbox payments and loopback via npm run dev. SQLite was backed up before migration from version 3 to version 4. Integrity and foreign key checks passed.
- Ruff lint and format passed. Pytest passed 21 tests with one PostgreSQL-only skip. Frontend format, lint, typecheck, seven tests, production build and standalone staging passed.
- Chrome exercised the standalone UI and FastAPI with mocked hosted links and signed review and approval events on an isolated SQLite fixture. The initial exact text assertion timed out. The rerun confirmed the review text and unlocked publishing. In the dev app, local email and SMS, ride publication, payment decline and retry, mobile chat, cancellation, refund and withdrawal passed. The first cancellation timed out. The rerun focused and reloaded the passenger tab before cancelling. The original test booking was also refunded and its ride withdrawn through the domain functions. Both services passed health checks.

## 28 December 2026 - Verification and sandbox checkout

- Added server-only Twilio Verify adapters for email via SendGrid and Indian SMS with a designated test account, fixed test recipients, throttling, attempt limits, provider challenge binding and device-bound recovery. Local inbox mode remains active.
- Added a local sandbox with decline, retry, confirmation and refund outcomes. The optional Razorpay Test Mode integration rejects live keys and production checkout, checks signatures, fetches captured payments, reconciles orders and processes test refunds. Added opt-in Google Routes estimates. See [provider setup](providers.md).
- Browser checks passed for local email and SMS verification, password recovery and sign-in, trip publication, sandbox decline and successful retry, chat, cancellation and refund. The SQLite database passed integrity and foreign key checks after restart. Confirmed frontend and API health and ride detail rendering.
- Ruff lint and formatting passed. Backend pytest passed 20 tests with the PostgreSQL-only test skipped. Frontend formatting, lint, typecheck, all seven tests, production build and staging passed.
- Provider tests used mocked HTTP responses. No external credentials were configured or messages or funds sent. Twilio delivery, hosted Razorpay checkout and Google Routes have not been tested against provider accounts. HyperVerge automation and live payouts remain disabled.


## 28 December 2026 - Next.js and SQLite integration completed

- Next.js 16.5.0 now runs on loopback port 3000 with FastAPI on port 8000. Root `npm run dev` starts both. The temporary React preview is retired. Tested a cold start and kept the existing SQLite database. The launcher uses the local Python 3.12 virtual environment with locally cached packages on this machine and Node 24. Fresh installs target Python 3.13 and Node 22.
- Migrated a copy before applying revision 3 to the development database. Preserved accounts, sessions, trips and bookings. Verified SQLite integrity, foreign keys and a timestamped backup.
- Added profiles, preset avatars, saved vehicles, simulated verification and browser-bound demo recovery, intermediate stops, map links, advanced filters, notification polling, messaging, booking summaries, ratings, blocking, reports and a moderator dashboard. Added mobile navigation and system dark mode.
- Frontend Prettier, ESLint, TypeScript, all seven unit tests, production build and standalone staging passed. Backend Ruff lint and formatting passed. Pytest passed 16 tests, including concurrent seat admission, recovery replay, participant isolation, review timing, report resolution and simulated payout deduplication. One PostgreSQL-specific test was skipped.
- Chrome passed registration, sign-out, recovery, sign-in, profile edits, demo email verification, saved vehicle publication, waypoint search, booking confirmation, cross-account messages, cancellation and withdrawal. Checked mobile dark mode at 390 px. The SQLite database contains synthetic test records.
- Added CI configuration. Hosted CI, external messaging, live user verification, payment sandbox credentials, automatic provider refunds and payouts, and production deployment remain unverified or unavailable. The development server never sends real funds, messages or identity documents. Map links open externally. The safety panel provides emergency guidance and cannot dispatch help.
- Earlier entries below record historical blockers, including the now-resolved Next.js installation.


## 28 December 2026 - HumSafar rename and Next.js startup

- Renamed the app, package metadata, health service identifiers and session cookie. Preserved the SQLite database. Both preview browser flows passed, as did six Node tests, Ruff and 13 pytest tests with one PostgreSQL-only skip.
- The actual npm run dev command invokes next dev --webpack. The Next.js executable is missing and registry requests failed with EACCES. The development API allows both loopback origins on ports 3000 and 3001 so Next.js can run alongside the preview.


## 28 December 2026 - Native development run

- Started the FastAPI app on loopback with persistent SQLite and no Redis or Docker. Served a temporary React bundle on port 3000 using the existing pages with local routing and fetch adapters. The ignored preview uses locally available dependencies and does not exercise Next.js server rendering, middleware or the proxy route.
- Ruff passed. Pytest passed 13 tests with the disposable PostgreSQL test skipped. The available Python 3.12 runtime and cached libraries differ from the locked deployment environment.
- Chrome smoke checks passed for registration, demo verification, ride publication and withdrawal, search, passenger reservation, confirmation, cancellation and logout. Repeated the passenger test after a restart. Readiness passed and all three seeded ride IDs persisted with three seats available each.
- Standard Next.js build and production PostgreSQL, Redis and provider checks remain outstanding.


## 28 December 2026 - Marketplace integration

- Added Alembic revision 20261228_0002, persistent sessions, production beta invitations, driver eligibility, whole-ride publication and search, transactional holds, cancellation and owner dashboards.
- Connected Next.js pages through server reads and a same-origin POST handler. Added Google Maps directions links, demo confirmations, Razorpay order creation, capture review and processed refund handling. See [local setup](../start.md), [API](api.md) and [beta checklist](beta-release.md).
- Development starts with empty inventory and accepts synthetic accounts. Production requires separate storage, invitations and manual approval. HyperVerge automation, refund issuance, payouts, spatial discovery, multi-stop routing and WebSocket marketplace events remain open.

| Check | Result |
| --- | --- |
| Backend domain tests | 8 passed with Python 3.12 unittest and SQLite using the migration SQL. Includes invitation replay, session revocation, ownership, filtering, availability, order reuse, webhook replay, late capture and refund handling. |
| Frontend tests | 6 passed via Node 24 built-in TypeScript loading with a relative import resolver. Includes four search/fixture tests and two mocked HTTP mutation tests. |
| Static checks | Python compileall, git diff --check and docker compose config passed. |
| Standard toolchain | npm ci failed with registry access denied. Prettier, ESLint, Next type generation, TypeScript, tsx and build unavailable. Python 3.13, Ruff, pytest and API dependencies unavailable. Package retrieval blocked. |
| Integration | Added a PostgreSQL HTTP test gated by TEST_DATABASE_URL. Docker engine unavailable. Alembic on PostgreSQL, concurrent reservations, HTTP and browser flows, provider sandboxes and deployment remain unverified. |

Earlier verification below applies to the original demo only.

## 3 December 2026 · Foundation and premium frontend

- Initialized the HumSafar Git repository and added environment, security, linting, formatting and dependency lockfiles. Compose defines Next.js, FastAPI, a one-shot Alembic migration, PostgreSQL/PostGIS and Redis.
- Documented module ownership, data relationships, inventory consistency, marketplace API contracts and provider boundaries for Razorpay, HyperVerge and Google Maps. The backend currently serves HTTP liveness, readiness, OpenAPI and an origin-checked WebSocket probe.
- Built the responsive intercity landing page with navigation, route search, popular routes, how it works, safety, benefits, FAQ, footer and a publish action. Built ride search, ride detail, login, registration, and both dashboard layouts.
- Added URL-based search filters and sorting, sample itineraries, loading and empty states, and shared accessible UI primitives and motion. Forms and dashboards use synthetic data. The driver dashboard includes a publication preview. Live account creation, ride publication, booking and provider integrations belong to later blocks.
- Used Webpack for the Next.js scripts after the local environment blocked the Turbopack PostCSS worker’s socket. The production build stages static and public assets into the standalone server output.

## Verification

| Check | Result |
| --- | --- |
| Frontend Prettier, ESLint, TypeScript, and production build | Passed |
| Frontend unit tests | 4 passed for India dates, query validation, seat filtering, ride lookup and numeric fares |
| Backend Ruff and pytest | Passed, including 5 HTTP and WebSocket tests |
| Built frontend HTTP smoke test | Passed for every page, filtered and empty results, missing ride, health and optimized artwork |
| Native API smoke test | PostgreSQL 17.12, PostGIS 3.5.6 and Redis 8.0.3. Alembic reached revision `20261203_0001`, liveness and readiness returned 200, OpenAPI was served, and WebSocket accepted a configured origin and rejected an untrusted one. |
| Docker Compose validation | Docker Compose v5.8.1 parsed the five services and migration dependency. Container startup was blocked by the missing local Docker daemon. |
| Browser preview | The browser access host was unavailable and the native Chrome controller timed out. Visual and interaction checks remain outstanding. |

## Hero artwork

Built-in image generation created [western-ghats-carpool.webp](../frontend/public/images/western-ghats-carpool.webp). The image was optimized to WebP for the repository.

> Use case: photorealistic-natural. Asset type: wide hero banner photograph for HumSafar, an original Indian intercity carpooling site. Produce a single cinematic photoreal travel editorial image, very wide landscape framing. Three Indian friends in their late twenties beside a refined silver-gray compact SUV on a safe paved roadside pull-off in the Western Ghats, with deep layered forest-green hills under soft late-afternoon haze. Capture a candid pre-trip moment, one friend resting their hand lightly on the vehicle, the others interacting naturally. Position the car and all people entirely within the right half of the frame, visible from at least waist up, no foreground elements blocking faces. The left 52 percent is uninterrupted dark evergreen hills and subtle blurred trees, with minimal detail and clear dark negative space for white text overlay. Lush road-trip atmosphere, believable Indian styling, quiet analog travel photography, deep green and soft yellow sunshine, highest contrast at right. No text, graphics, logos, readable license plates or watermarks.
