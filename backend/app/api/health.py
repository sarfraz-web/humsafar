from typing import Literal

from fastapi import APIRouter, Request, Response, WebSocket, status
from pydantic import BaseModel

router = APIRouter(tags=["health"])


class Liveness(BaseModel):
    status: Literal["ok"] = "ok"
    service: Literal["chalsaath-api"] = "chalsaath-api"


class ReadinessChecks(BaseModel):
    postgres: bool
    redis: bool


class Readiness(BaseModel):
    status: Literal["ready", "unavailable"]
    checks: ReadinessChecks


@router.get("/api/v1/health/live")
def live(response: Response) -> Liveness:
    response.headers["Cache-Control"] = "no-store"
    return Liveness()


@router.get(
    "/api/v1/health/ready",
    responses={503: {"model": Readiness, "description": "Required dependency unavailable"}},
)
def ready(request: Request, response: Response) -> Readiness:
    response.headers["Cache-Control"] = "no-store"
    dependencies = request.app.state.dependencies
    checks = ReadinessChecks(
        postgres=dependencies.postgres_ready(),
        redis=dependencies.redis_ready(),
    )
    if checks.postgres and checks.redis:
        return Readiness(status="ready", checks=checks)
    response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    return Readiness(status="unavailable", checks=checks)


@router.websocket("/ws/health")
async def websocket_health(websocket: WebSocket) -> None:
    if websocket.headers.get("origin") not in websocket.app.state.settings.allowed_origins:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return
    await websocket.accept()
    await websocket.send_json(Liveness().model_dump())
    await websocket.close(code=status.WS_1000_NORMAL_CLOSURE)
