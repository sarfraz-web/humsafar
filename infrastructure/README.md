# Development infrastructure

`compose.yaml` at the root defines Next.js, FastAPI, a one-shot Alembic migrator, PostgreSQL 17 with PostGIS, and Redis. Compose exposes only the web and API ports on loopback. It stores database state in the named `postgres-data` volume.

```sh
curl -fsS http://127.0.0.1:3000/api/health
curl -fsS http://127.0.0.1:8000/api/v1/health/live
curl -fsS http://127.0.0.1:8000/api/v1/health/ready
docker compose exec postgres psql -U chalsaath -d chalsaath -c 'SELECT PostGIS_Lib_Version();'
docker compose logs migrate api web
docker compose down
```

Update `ALLOWED_ORIGINS` in `.env` when changing the web port. It takes a JSON array of exact origins. The compose PostGIS image runs as linux/amd64 and needs emulation on ARM hosts. The development database account owns the schema and can bootstrap PostGIS. Provision the extension separately and use distinct migration and least-privilege application roles in production.

## Native frontend and API

The frontend preview can run on its own. Use `npm ci` then `npm run dev` in `frontend/`.
To exercise the production output locally, use `npm run build` followed by `HOSTNAME=127.0.0.1 npm start`.

To run the API on the host, use `uv sync --locked` then `uv run uvicorn app.main:app --reload` in `backend/`. Liveness and the WebSocket probe work immediately. To make readiness pass, use a PostgreSQL instance with PostGIS installed and a Redis instance. Set `DATABASE_URL` to a `postgresql+psycopg://` URL or set the individual `DATABASE_*` values, set `REDIS_URL`, and run `uv run alembic upgrade head` before starting the API.

Compose is a local development setup. Production ingress terminates TLS, routes browser traffic over the same origin, and injects secrets through the deployment platform. Database and cache traffic stays private.
