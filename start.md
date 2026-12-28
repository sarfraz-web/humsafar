# Local development

From the repository root run `npm run dev`. Wait for the HumSafar ready message while the main pages compile. Open [HumSafar](http://127.0.0.1:3000) or [the API explorer](http://127.0.0.1:8000/docs). Use Node 22 and uv with Python 3.13 on a clean machine. The launcher uses npm ci and uv sync --locked for missing installations and reuses a running HumSafar SQLite API. No container or Redis service is required. Stop the foreground command with Ctrl+C.

The development server creates backend/.dev/market.sqlite3, migrates it in place and seeds three trips for tomorrow. Only use synthetic details and throwaway passwords. Keep all test accounts under @example.test. The default local inbox shows a code on screen. Recovery works only in the last signed-in browser for seven days and is disabled for moderators. With the defaults, no texts, emails, identity documents or funds are sent. To enable test delivery, sandbox payments or driving estimates see [provider setup](docs/providers.md).

From backend, use the environment's Python interpreter for these optional tasks.

- `python dev.py --backup` writes an integrity-checked SQLite snapshot under .dev/backups. Startup snapshots an existing database before upgrades and on the first start on a new UTC day. Test a copy with `python dev.py --check-restore PATH_TO_SNAPSHOT`. This checks integrity, references and required tables in an isolated temporary folder. Snapshots stay local. Do not commit database files.
- `python dev.py --grant-moderator ACCOUNT_ID` grants a synthetic account local moderator access. Copy its ID from Account reference on its dashboard. Only an operator with local database access should run this command. The dashboard shows counts, open reports and simulated payout actions. No default admin login exists.
- For separate terminals, start `python dev.py --seed` in backend and `npm run dev` in frontend. The frontend proxies browser mutations and renders data from FastAPI.

## Walkthrough

1. Open [registration](http://localhost:3000/register). Use a fictional display name, driver@example.test and a unique throwaway password. Choose Driver.
2. Simulate verification, publish a Pune to Mumbai trip for tomorrow in Indian time, and check its listing. Use fictional vehicle details and public meeting points.
3. In a private browser window register passenger@example.test. Search for tomorrow's trip and reserve seats. The dashboard shows the fare and hold deadline.
4. Confirm the demo booking. Check remaining seats from the first browser. Cancel the booking to restore capacity. Withdraw the empty ride from the driver dashboard.

Use the inbox on either dashboard to view booking details and exchange synthetic messages before cancellation.

## Diagnostics

Check [API readiness](http://localhost:8000/api/v1/health/ready), [development API docs](http://localhost:8000/docs) and [web health](http://localhost:3000/api/health). Next.js uses API_ORIGIN on the server, defaulting to http://127.0.0.1:8000 outside Compose. Keep the same browser hostname throughout a session. Include the exact browser origin in ALLOWED_ORIGINS if you change the port.

For a native test run use the commands in README.md. For HTTP integration tests, point DATABASE_URL and TEST_DATABASE_URL at the same disposable PostgreSQL/PostGIS test database using the postgresql+psycopg scheme. From backend run `uv run alembic upgrade head` followed by `uv run pytest`. Tests create synthetic records. Keep the test database separate from any deployed environment.

## Local browser regression

With the default local verification, identity and payment modes, run the root development command and wait for the ready message. Run the following from the root using Chrome and Playwright. Set HUMSAFAR_PLAYWRIGHT to a local Playwright package path if it is outside normal Node module resolution.

```sh
node infrastructure/browser-check.cjs
node infrastructure/browser-check.cjs --approval
```

After the frontend production build, use the backend virtual environment's Python from the repository root to run `python infrastructure/journey-check.py`. This launches a separate standalone app and API on loopback ports 3001 and 8002 with temporary SQLite data for a driver, passenger and two moderators and closes them after the test.

Each development browser check creates two synthetic accounts in the development database. Successful runs cancel the test booking, withdraw the listing and remove the saved vehicle. The history remains for review. See [Android](android/README.md) for the separate device build and reverse tunnel.
