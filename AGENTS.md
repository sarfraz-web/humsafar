# ChalSaath

- Keep the product focused on Indian intercity carpools. Preserve module boundaries so future mobility products can add their own inventory and booking rules.
- Use the Next.js App Router and TypeScript strict mode. Prefer Server Components and isolate browser behavior in Client Components. Reuse semantic tokens and shadcn/ui primitives. Keep visible focus, accessible labels, reduced-motion support and useful loading, empty and error states.
- Keep FastAPI routers thin. Domain modules own use cases and persistence. Validate API inputs with Pydantic, use SQLAlchemy sessions within explicit transaction boundaries and record schema changes in Alembic.
- Keep dates in UTC for persisted timestamps, accept offset-aware RFC 3339 at API boundaries, and use Asia/Kolkata for local departures. Store money as integer paise with a currency code.
- Enforce authorization on the server per resource and action. Keep secrets server-side, limit provider credentials by scope, validate signed webhooks against raw bytes and make their processing idempotent. Minimize personal data, redact logs and keep verification documents with the provider.
- Never send real account, card or identity details through demo screens. Use synthetic fixtures and present visible demo labels.
- Run frontend lint, formatting, type checks, tests and build and backend Ruff and pytest checks for affected changes. Update the API or architecture docs when contracts change and record completed checks in docs/progress.md.
