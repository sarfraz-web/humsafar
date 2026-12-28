# HumSafar development integrations

Run `npm run dev` from the project root. FastAPI reads the Git-ignored root .env and optional backend/.env at startup. Local development always uses backend/.dev/market.sqlite3. Restart both services after configuration changes. Keep secrets out of frontend files, browser storage, screenshots, logs and version control.

## Mobile OTP

Use VERIFICATION_MODE=local for local development. Enter 000 followed by seven digits. The local code appears on the verification screen and expires after five minutes. Use a different synthetic number for each test account. Local code display is disabled in production.

For optional SMS delivery configure a [Twilio Verify service](https://www.twilio.com/docs/verify/api/verification) for six digits. Set VERIFICATION_MODE=twilio, TWILIO_API_KEY_SID, TWILIO_API_KEY_SECRET and TWILIO_VERIFY_SERVICE_SID server-side. Development accepts the alias 0001234567 for a single consenting test recipient set in VERIFY_SMS_TO using +91 and ten digits. This sends an actual SMS and may incur charges. Production accepts Indian mobile numbers directly, requires Redis and keeps invitation checks on new accounts.

A challenge lasts five minutes with five checks and a 30-second resend cooldown. New challenges replace old tickets. Keep phone numbers, OTPs and tickets out of logs. The development login page shows the fixed alias in Twilio mode. Use an unbound test recipient for recovery. A local test number and an SMS recipient are separate identities. After changing backend configuration, restart the API. Check GET /api/v1/auth/otp/mode for local=false and sandbox=true before a consented SMS test. A successful Twilio response must match the verification SID and destination.

## Recovering an unlinked account

Choose **Recover an existing account** on the login page. Enter the original email and previous password, then verify the new mobile number. In development use synthetic credentials only. For forgotten passwords or moderator accounts, use **Use a support code** after support independently establishes ownership. Never authorize a recovery based solely on the new phone or a matching name.

An authorized operator runs `python -m app.operator_cli recover-mobile ACCOUNT_ID` from the backend directory in the restricted production environment. For a synthetic SQLite account use `.venv/Scripts/python.exe -m app.operator_cli recover-mobile ACCOUNT_ID --dev` from that directory. Deliver the printed code privately through a verified channel and never log it. The database stores only its digest. The code expires after 15 minutes. Reissuing invalidates the previous code and pending recovery tickets. Completing recovery revokes existing sessions. Linked and restricted accounts are ineligible.

## Sandbox checkout

The default PAYMENT_MODE=local_sandbox exercises the booking state machine offline. Reserve a trip, select **Open sandbox checkout**, then choose **Simulate decline** or **Simulate success**. A decline leaves the original hold deadline intact. A successful checkout records one simulated capture. Cancelling before departure restores capacity and records the refunded state.

For [Razorpay Test Mode](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/) set PAYMENT_MODE=razorpay_test and configure RAZORPAY_KEY_ID with an rzp_test_ key and RAZORPAY_KEY_SECRET from the matching test account. Enable automatic capture in the test environment. Restart the application and start a new reservation. Do not switch provider modes on an active order. Use only synthetic details and provider test instruments. The backend rejects live keys, missing keys and production checkout.

The order amount comes from the reservation. The browser submits the signed checkout result. The backend verifies the signature and fetches payment status before confirming the seat. If checkout closes or a capture is delayed, use **Check test payment** before trying again. Never pay twice for a pending booking. Status checks use the authenticated Razorpay order API. Late or mismatched captures are flagged for review. For paid cancellations the server requests a full test refund once and leaves ambiguous outcomes pending. Check provider records before any manual retry.

Optional signed webhooks use RAZORPAY_WEBHOOK_SECRET and POST /api/v1/webhooks/razorpay on FastAPI. Only payment.captured and refund.processed affect state. The local test flow does not require a public tunnel. Keep the development server private.

## Driving estimates

To show **Estimate with Google Maps** on trip details, set GOOGLE_MAPS_SERVER_KEY to a server key restricted to the [Routes API](https://developers.google.com/maps/documentation/routes/compute_route_directions) and the appropriate origin IP. Use provider quotas. An estimate sends only the public route waypoints on request. Calls require sign-in and may incur provider charges. The normal Google Maps directions link works without a key.

## Service boundaries

Payouts are internal test records only. The driver dashboard shows the latest 100 confirmed bookings and settlement status. A moderator can record a sandbox payout after arrival once payment and report reviews clear. Keep the development server private.

## Driver identity

The default IDENTITY_MODE=local uses a synthetic approval. For [HyperVerge Onboard Links](https://docs.internal.hyperverge.co/workflow-orchestrator/onboard-links/) use only a provider-approved synthetic test workflow. No live workflow or real documents. The mode flag cannot determine what kind of tenant the provider issued.

1. Register a synthetic driver. Copy the dashboard account reference to HYPERVERGE_ACCOUNT_ID in the private root .env.
2. Set IDENTITY_MODE=hyperverge_test, HYPERVERGE_APP_ID, HYPERVERGE_APP_KEY, HYPERVERGE_WORKFLOW_ID and HYPERVERGE_LINK_HOST. Use the exact lowercase hostname for the hosted link supplied by the provider, without scheme or path. Keep PAYMENT_MODE=local_sandbox. Restart with npm run dev.
3. Select **Start HyperVerge test** and open the link in a separate tab. The API sends an opaque transaction reference, workflow ID and 30-minute expiry. The hosted link stays in page memory. If lost, wait for expiry before restarting. The app never accepts browser approval. Dashboard status refreshes automatically.
4. For local testing, independently check the matching transaction in the provider console. From backend run `python dev.py --identity-decision REFERENCE review` using the project Python environment. A review allows 24 hours. Use approved or declined for the final decision. Only pending and review states accept decisions. Declines and expired attempts can be retried. Changing the app, workflow or designated account isolates prior decisions.

### Optional trusted relay

This is a HumSafar contract. Direct HyperVerge webhook compatibility is unconfirmed. Only connect a trusted service that authenticates provider results and verifies tenant, workflow and transaction before signing a decision. Keep HYPERVERGE_WEBHOOK_SECRET unset to disable this route. Otherwise share a dedicated random secret of at least 32 characters only with that relay. Never forward provider documents or raw KYC responses.

POST /api/v1/webhooks/identity-relay directly to FastAPI with a JSON body such as `{"reference":"0123456789abcdef0123456789abcdef","state":"review"}`. Send the lowercase hex HMAC-SHA256 of the exact request bytes in X-HumSafar-Signature. A valid envelope returns 204 even for stale or duplicate events. Invalid signatures return 403. The first final decision wins. The relay has no Next.js proxy route.

## Browser notifications

Install the optional signing dependency in the API environment using `uv pip install -r requirements-push.txt` from backend. Development keeps a generated private key in the ignored .dev directory. For deployment provision a stable P-256 PEM file readable by the API, set PUSH_KEY_FILE and supply a monitored mailto address as PUSH_SUBJECT. Protect the file and keep the public key stable across workers.

With a secure browser origin and notification permission, opt in on the inbox screen. Delivery uses a leased queue of unseen notices for unexpired sessions. It sends a bodyless signed request to supported Google, Mozilla or Apple push endpoints. The service worker displays a generic alert that opens the inbox. Permanent 404 and 410 responses remove the binding. Temporary errors trigger retries. Logout removes the session binding. Test real delivery with the browser tab closed, permissions revoked and a rotated endpoint before launch. Native Android WebView push requires a separate native transport.
