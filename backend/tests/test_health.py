from unittest.mock import Mock

import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from app.core.dependencies import ServiceDependencies
from app.core.settings import Settings
from app.main import create_app


@pytest.fixture
def client():
    with TestClient(create_app(Settings(_env_file=None))) as test_client:
        yield test_client


def test_liveness_without_dependencies(client: TestClient):
    response = client.get("/api/v1/health/live")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "service": "humsafar-api"}
    assert response.headers["cache-control"] == "no-store"


def test_readiness_when_unconfigured(client: TestClient):
    response = client.get("/api/v1/health/ready")
    assert response.status_code == 503
    assert response.json() == {
        "status": "unavailable",
        "checks": {"postgres": False, "redis": False},
    }


def test_readiness_when_both_services_respond(client: TestClient):
    dependencies = Mock(spec=ServiceDependencies)
    dependencies.postgres_ready.return_value = True
    dependencies.redis_ready.return_value = True
    client.app.state.dependencies = dependencies

    response = client.get("/api/v1/health/ready")
    assert response.status_code == 200
    assert response.json() == {"status": "ready", "checks": {"postgres": True, "redis": True}}


def test_websocket_health_for_allowed_origin(client: TestClient):
    with client.websocket_connect("/ws/health", headers={"Origin": "http://localhost:3000"}) as ws:
        assert ws.receive_json() == {"status": "ok", "service": "humsafar-api"}
        with pytest.raises(WebSocketDisconnect) as closed:
            ws.receive_json()
        assert closed.value.code == 1000


def test_websocket_rejects_unknown_origin(client: TestClient):
    with (
        pytest.raises(WebSocketDisconnect) as closed,
        client.websocket_connect("/ws/health", headers={"Origin": "https://example.invalid"}),
    ):
        pytest.fail("Untrusted origin opened a connection")
    assert closed.value.code == 1008


@pytest.mark.parametrize(("postgres", "redis"), [(True, False), (False, True)])
def test_single_service_outage(client, postgres, redis):
    deps = Mock(spec=ServiceDependencies)
    deps.postgres_ready.return_value = postgres
    deps.redis_ready.return_value = redis
    client.app.state.dependencies = deps
    result = client.get("/api/v1/health/ready")
    assert result.status_code == 503
    assert result.json()["checks"] == {"postgres": postgres, "redis": redis}
    assert client.get("/api/v1/health/live").status_code == 200
    deps.postgres_ready.return_value = deps.redis_ready.return_value = True
    assert client.get("/api/v1/health/ready").status_code == 200
