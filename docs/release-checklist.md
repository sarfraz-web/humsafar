# HumSafar release checklist

Updated 28 December 2026. The current build is for synthetic testing. Keep the development SQLite database local, use sandbox checkout and leave real payments disabled. Checked items have verification evidence in [progress](progress.md). Review open release gates before inviting real travellers.

## 1. Booking correctness

- [x] Authorize driver actions per ride. Require departure before start, a six-digit code for new boardings, a 15-minute grace period before absence and all attendance recorded before completion.
- [x] Accept or reject requests, expire holds and disallow payment before acceptance. Test simultaneous attempts and retries for one seat.
- [x] Preserve seat assignments and booked fares during edits. Notify passengers and reject earlier departures with reservations.
- [x] Price intermediate stops in paise, reuse seats on adjacent legs, prevent overlap and publish optional weekly repeats within the search horizon.
- [x] Publish structured preferences and opt into passenger verification. Show available seats and segment fares.
- [x] Reconfirm changed cancellation fees, release seats and account for the refund in the local sandbox.
- [x] Reconcile synthetic partial refunds after timeout and reject mismatches without repeating the refund.
- [ ] Validate partial refunds and ambiguous failures in an actual provider test tenant. Verify reconciliation with delayed and duplicated callbacks.

## 2. Trust and safety

- [x] Test local phone and email verification, provider response fixtures, public profile opt-in, preset avatars and post-trip reviews.
- [x] Allow itinerary sharing through the device and a manually opened emergency dialler. Never initiate an automatic emergency call.
- [x] Show sessions, revoke another session, restrict accounts with moderator authorization and record actions. Keep active travel commitments visible for resolution.
- [x] Flag no-shows and potential travel overlaps for review. Keep provider decisions separate from moderator actions.
- [x] Flag matching names and vehicles for manual review. Record escalations and independent decisions. Handle disputed no-shows, one appeal and an independent moderator decision.
- [x] Match identical approved thumbnails, retain open escalations after deletion and verify the 90-day closed-case boundary.
- [ ] Obtain approval for retention periods, backup expiry, support procedures and case handling outside duplicate review.
- [ ] Validate production account verification, recovery and contact ownership independently of synthetic verification. Verify scoped HyperVerge decision delivery against an authorized test tenant.
- [x] Exercise opt-in thumbnail upload, moderator approval, deletion, one-time emergency contact invites, revocation and confirmed trip sharing.
- [ ] Review real-device photo selection, consent language and the moderation escalation procedure.

## 3. Discovery and communication

- [x] Test six-city landmark lookup, simulated nearby-city selection, search filters, route preview links and role-aware sign-in.
- [x] Store recent searches locally and saved rides and routes per account. Notify watchers of matching stop pairs, including intermediate pickups.
- [x] Provide an inbox, unread counters, seen and typing state, participant-only conversation and block controls. Offer opt-in tab alerts.
- [x] Test mobile navigation, dark appearance, dashboard feedback and form state. Provide a profile progress indicator.
- [x] Switch navigation, search and account fields between English, Hindi and Marathi.
- [x] Translate offline copy, search and navigation accessibility labels and selected ticket controls into Hindi and Marathi.
- [x] Extend Hindi and Marathi copy across travel, account, safety, admin, notification and billing screens.
- [ ] Review residual English fallbacks, provider errors, accessibility labels and native Android copy with fluent speakers.
- [x] Test browser push registration, signing, endpoint rotation, unsubscribe, logout and expired endpoint cleanup with fixtures.
- [ ] Confirm closed-tab delivery through a live browser push service. Add native Android push if required for WebView users.
- [x] Test local GPS landmark ranking, pickup and drop-off selection, map geometry, ETA display and fit controls with simulated inputs.
- [ ] Verify live routing, tile capacity, geographic coverage and location permission handling on physical devices.

## 4. Financial operations

- [x] Review metrics, disputes, late captures, pending refunds, driver earnings and settlement activity in a moderator-only workspace.
- [x] Calculate commission on the original fare, apply local offers and referral rewards, and download synthetic invoices.
- [x] Block settlement on a dispute, resolve it as a moderator and record a single simulated payout. Verify the resulting ledger.
- [ ] Complete provider acceptance with external sandbox records. Keep real charging, payouts and customer invoices disabled pending separate release approval.

## 5. Android and installation

- [x] Provide a web manifest, app icons, boarding QR, manual entry and opt-in offline itinerary. Verify Chrome cache isolation and cancellation cleanup.
- [x] Implement an Android WebView client with restricted navigation, debug loopback, HTTPS release origin, reconnect, approximate location and emergency dialler handoff. Test navigation logic and parse Java and XML.
- [x] Build and sign the debug APK with local Android SDK tools. Verify the launcher, compiled activity, signatures, alignment and SDK lint.
- [ ] Confirm the Gradle CI artifact. Test the emulator, physical devices, OS back behavior, install, reconnect, sharing, downloads, permissions and QR image recognition.
- [ ] Configure release signing outside version control. Verify the signed bundle and complete distribution review. See [Android build guide](../android/README.md).

## 6. Reliability and release gates

- [x] Validate backend and frontend suites, the production web build, standalone browser journeys, a local concurrency sample and readiness probes.
- [x] Snapshot the existing development database before migration and on first startup each UTC day. Rehearse restoration into isolated temporary storage.
- [ ] Exercise Alembic on a disposable PostgreSQL/PostGIS cluster with realistic concurrent mutations. Validate Redis throttling and event capacity.
- [x] Test readiness and recovery on individual service failures, sign-in failure redaction and isolated backup restoration.
- [ ] Exercise production-scale load, alerting, log redaction, dependency outages, off-host encrypted backups, retention, disaster recovery and rollback.
- [x] Check mobile menu focus restoration, localized search and offline labels and an artificially delayed save in Chrome.
- [ ] Complete keyboard, screen reader, contrast, slow-network and real-device coverage across workflows. Obtain privacy, security, operational and launch reviews.
