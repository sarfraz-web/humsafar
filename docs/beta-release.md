# Controlled beta checklist

This is a release checklist. Deployment and live provider operation have not been verified.

- Provision separate PostgreSQL/PostGIS and Redis instances and a TLS ingress. Never promote the demonstration database. Assign migration and runtime privileges separately, back up the database and test a restore. Keep Redis private.
- Set APP_ENVIRONMENT=production on both services. Configure API_ORIGIN on the web server and exact HTTPS ALLOWED_ORIGINS on FastAPI. Restrict the API to internal traffic except the Razorpay webhook. Send browser traffic to Next.js. Cap request sizes and rate-limit by client IP at ingress.
- Use Python 3.13 and Node 22. Run all README checks including the disposable PostgreSQL test. Apply Alembic migrations before enabling traffic. Verify readiness, cookie security, booking races, logout and authorization on staging.
- In the production API container, run `python -m app.operator_cli invite` to issue a single-use invitation valid for 48 hours. Deliver the token privately. Only the digest is persisted.
- For manual HyperVerge onboarding, start a provider-hosted check through the provider console and bind it to the exact account reference shown on the driver dashboard. Check the decision and account binding independently. After approval, a trusted operator can run `python -m app.operator_cli verify-driver ACCOUNT_ID PROVIDER_REFERENCE`. Supply only an opaque unique transaction reference. Never store identity documents here. Hosted onboarding and signed status relay support are limited to [synthetic tests](providers.md). Production remains manual.
- Live payments are disabled. See [provider setup](providers.md) for non-production Razorpay tests, delivery and local refund checks. Never enable real charges from this build.
- Review unresolved refunds and mismatched or late captures against provider records. A timeout can mean the request was accepted. Check the existing refund before attempting another. Live payouts remain disabled.
- Stop rollout on failed checks. Disable new invitations, preserve payment events and reconcile pending funds before reverting application images. Downgrading the marketplace migration drops marketplace data.

Provider references include [Razorpay orders](https://razorpay.com/docs/api/orders/create/), [webhook validation](https://razorpay.com/docs/webhooks/validate-test/) and [Google Maps URLs](https://developers.google.com/maps/documentation/urls/get-started).
