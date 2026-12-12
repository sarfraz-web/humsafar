# ChalSaath

**Safar bhi, saath bhi.** ChalSaath is an intercity carpooling platform for India. The repository includes the Next.js site, FastAPI marketplace and invitation-only beta deployment configuration. Local development supports synthetic rides and accounts. See the [controlled beta runbook](docs/beta-release.md).

## Start locally

From the repository root, run `python3 infrastructure/init_local.py`, then `docker compose up --build --wait`. Open [local registration](http://localhost:3000/register) with a synthetic email. If a previous development setup has signup disabled, run `python3 infrastructure/init_local.py --enable-local-signup` and repeat the Compose command. See the [setup and run guide](start.md).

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
# humsafar
# humsafar
