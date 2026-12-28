"""Run against a disposable PostgreSQL database after alembic upgrade head."""

import os
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr

from app.core.settings import Settings
from app.main import create_app
from app.market.accounts import uid
from app.market.contracts import IST, now


@pytest.mark.skipif(not os.getenv("TEST_DATABASE_URL"), reason="Needs migrated test Postgres")
def test_market_http():
    config = Settings(
        _env_file=None,
        app_environment="test",
        redis_url=None,
        database_url=SecretStr(os.environ["TEST_DATABASE_URL"]),
    )
    api = "/api/v1"
    headers = {"Origin": "http://localhost:3000"}
    account = {"display_name": "Driver", "password": uid(), "email": uid() + "@example.test"}
    with TestClient(create_app(config)) as client:
        register = api + "/auth/register"
        assert client.post(register, json=account).status_code == 403
        client.headers.update(headers)
        response = client.post(register, json=account)
        assert response.status_code == 201
        assert "httponly" in response.headers["set-cookie"].lower()
        assert client.post(api + "/me/verifications").status_code == 201
        start = now().astimezone(IST) + timedelta(days=1)
        ride = client.post(
            api + "/rides",
            json={
                "origin": {"city_id": "pune", "meeting_point": "A", "timestamp": start.isoformat()},
                "destination": {
                    "city_id": "mumbai",
                    "meeting_point": "B",
                    "timestamp": (start + timedelta(hours=3)).isoformat(),
                },
                "total_seats": 1,
                "price_minor": 20000,
                "color": "White",
                "model": "Example car",
                "luggage": "One bag",
            },
        )
        assert ride.status_code == 201
        ride_id = ride.json()["id"]
        assert client.get(api + "/rides/" + ride_id).json()["available_seats"] == 1
        assert client.post(api + "/auth/logout").status_code == 204
        assert client.get(api + "/me").status_code == 401
        account.update(email=uid() + "@example.test", display_name="Example Passenger")
        assert client.post(register, json=account).status_code == 201
        path = api + "/rides/" + ride_id + "/bookings"
        key = {"Idempotency-Key": uid()}
        hold = client.post(path, headers=key, json={"seats": 1})
        assert hold.status_code == 201
        assert client.post(path, headers=key, json={"seats": 1}).json() == hold.json()
        booking = api + "/bookings/" + hold.json()["id"]
        assert client.post(booking + "/payment-order").json()["state"] == "held"
        assert (
            client.post(booking + "/payment-result", json={"outcome": "success"}).json()["state"]
            == "confirmed"
        )
        assert client.get(api + "/me/bookings").json()["items"][0]["ride"]["id"] == ride_id
        assert client.post(booking + "/cancel").json()["state"] == "refunded"
        assert client.get(api + "/rides/" + ride_id).json()["available_seats"] == 1
