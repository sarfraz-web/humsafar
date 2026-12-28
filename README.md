# HumSafar

**Safar bhi, saath bhi.** HumSafar is an intercity carpooling platform for India. The repository includes the Next.js site, FastAPI marketplace and invitation-only beta deployment configuration. Local development supports synthetic rides and accounts. See the [controlled beta runbook](docs/beta-release.md), [release checklist](docs/release-checklist.md) and [Android build guide](android/README.md).

## Start locally

Run `npm run dev` from the repository root. Open [HumSafar](http://127.0.0.1:3000). The launcher starts Next.js and the FastAPI SQLite development server. Use a fictional mobile number starting with 000 followed by seven digits. Enter the local OTP shown on screen. See the [setup guide](start.md) for prerequisites, backups and moderation.

## Run checks

Use Node 22 and Python 3.13. Run the commands from the directories shown below.

```sh
# frontend/
npm ci
npm run format:check
npm run lint
npm run test
npm run typecheck
npm run build
```

```sh
# backend/
uv sync --locked
uv run ruff check .
uv run ruff format --check .
uv run pytest
```

See the [architecture](docs/architecture.md), [API contracts](docs/api.md), and [progress log](docs/progress.md).
