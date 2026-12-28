import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.community import router as community_router
from app.api.health import router
from app.api.market import fixtures
from app.api.market import router as market_router
from app.core.dependencies import ServiceDependencies
from app.core.limits import BurstLimits
from app.core.settings import Settings
from app.market import push, retention
from app.market.accounts import Problem, uid


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings()
    development = settings.app_environment != "production"

    @asynccontextmanager
    async def lifespan(application: FastAPI) -> AsyncIterator[None]:
        dependencies = ServiceDependencies.open(settings)
        application.state.dependencies = dependencies
        sender = push.configured(settings) if dependencies.database is not None else None
        application.state.sender = sender
        tasks = []
        if dependencies.database is not None and settings.app_environment != "test":
            tasks.append(asyncio.create_task(retention.worker(dependencies.database)))
        if sender:
            tasks.append(asyncio.create_task(push.worker(dependencies.database, sender)))
        try:
            yield
        finally:
            for task in tasks:
                task.cancel()
            await asyncio.gather(*tasks, return_exceptions=True)
            dependencies.close()

    application = FastAPI(
        title="HumSafar API",
        version="0.1.0",
        docs_url="/docs" if development else None,
        redoc_url=None,
        openapi_url="/openapi.json" if development else None,
        lifespan=lifespan,
    )
    application.state.settings = settings
    application.state.limits = BurstLimits()
    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins,
        allow_methods=["GET"],
        allow_headers=[],
    )
    application.include_router(router)
    application.include_router(market_router)
    if settings.app_environment == "test":
        application.include_router(fixtures)
    application.include_router(community_router)

    @application.exception_handler(Problem)
    @application.exception_handler(RequestValidationError)
    async def problem(request, exc):
        if isinstance(exc, RequestValidationError):
            exc = Problem(422, "Check the submitted fields, dates and times.")
        return JSONResponse(
            status_code=exc.status,
            media_type="application/problem+json",
            headers={"Cache-Control": "no-store"},
            content={
                "status": exc.status,
                "code": f"market_{exc.status}",
                "detail": exc.detail,
                "request_id": uid(),
            },
        )

    return application


app = create_app()
