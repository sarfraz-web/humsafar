from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr

import dev
from app.core.settings import Settings
from app.main import create_app
from app.market.accounts import uid


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(dev, "DATABASE", tmp_path / "test.sqlite3")
    dev.setup(True)
    settings = Settings(
        _env_file=None,
        app_environment="test",
        redis_url=None,
        database_url=SecretStr("sqlite:///" + dev.DATABASE.as_posix()),
    )
    with TestClient(create_app(settings), headers={"Origin": "http://localhost:3000"}) as http:
        yield http


def register(client):
    response = client.post(
        "/api/v1/auth/register",
        json={"display_name": "Tester", "email": uid() + "@example.test", "password": uid()},
    )
    assert response.status_code == 201
    cookie = "humsafar_session=" + client.cookies["humsafar_session"]
    client.cookies.clear()
    return {"Cookie": cookie}


def test_simultaneous_reservations(client):
    ride = client.get("/api/v1/rides").json()["items"][0]
    url = "/api/v1/rides/" + ride["id"]
    users = [register(client) for _ in range(2)]
    barrier = Barrier(2)

    def reserve(headers):
        barrier.wait(timeout=10)
        return client.post(
            url + "/bookings", json={"seats": 2}, headers={**headers, "Idempotency-Key": uid()}
        )

    with ThreadPoolExecutor(2) as pool:
        results = list(pool.map(reserve, users))
    assert sorted(r.status_code for r in results) == [201, 409]
    assert client.get(url).json()["available_seats"] == 1
    index = next(i for i, r in enumerate(results) if r.status_code == 201)
    cancel = "/api/v1/bookings/" + results[index].json()["id"] + "/cancel"
    assert client.post(cancel, headers=users[1 - index]).status_code == 404
    assert client.post(cancel, headers=users[index]).status_code == 200
    assert client.get(url).json()["available_seats"] == 3


def test_account_and_recovery(client):
    email = uid() + "@example.test"
    client.post(
        "/api/v1/auth/register", json={"email": email, "password": uid(), "display_name": "Test"}
    )
    assert (
        client.post(
            "/api/v1/me/profile", json={"display_name": "Example", "avatar": "car", "bio": "Test"}
        ).status_code
        == 200
    )
    assert (
        client.post(
            "/api/v1/me/vehicles", json={"model": "Test", "color": "Blue", "luggage": "Bag"}
        ).status_code
        == 200
    )
    assert len(client.get("/api/v1/me/settings").json()["vehicles"]) == 1
    path = "/api/v1/auth/challenge"
    assert (
        client.post(
            path,
            json={"purpose": "reset", "email": email},
            headers={"Cookie": "humsafar_device=other"},
        ).status_code
        == 403
    )
    for purpose in ("phone", "email", "reset"):
        data = {"purpose": purpose, "email": email}
        code = client.post(path, json=data).json()["demo_code"]
        payload = {**data, "code": code, "password": "new-password"}
        assert client.post(path, json=payload).json()["verified"]
        replay = client.post(path, json=payload)
        if purpose == "reset":
            assert replay.status_code == 403
        else:
            assert not replay.json()["verified"]
    assert client.get("/api/v1/me").status_code == 401
    assert (
        client.post(
            "/api/v1/auth/login", json={"email": email, "password": "new-password"}
        ).status_code
        == 200
    )


def test_community(client):
    from datetime import timedelta

    from app.market.contracts import now

    driver, passenger, stranger = [register(client) for _ in range(3)]
    api = "/api/v1"
    client.post(api + "/me/verifications", headers=driver)

    def stop(city, hours):
        return {
            "city_id": city,
            "timestamp": (now() + timedelta(hours=hours)).isoformat(),
            "meeting_point": "Station",
        }

    offer = {
        "origin": stop("mysuru", 2),
        "via": [stop("bengaluru", 6)],
        "destination": stop("pune", 22),
        "total_seats": 2,
        "price_minor": 30000,
        "color": "Red",
        "model": "Example",
        "luggage": "Bag",
    }
    client.app.state.settings.commission_bps = 850
    offer["preferences"] = ["music", "small bags"]
    result = client.post(api + "/rides", headers=driver, json=offer)
    assert result.status_code == 201, result.text
    assert result.json()["preferences"] == "music, small bags"
    client.app.state.settings.commission_bps = 0
    ride = result.json()
    assert ride["via"][0]["city"]["id"] == "bengaluru"
    params = {
        "departure_date": ride["origin"]["timestamp"][:10],
        "via_city_id": "bengaluru",
        "max_price": 30000,
    }
    assert client.get(api + "/rides", params=params).json()["items"][0]["id"] == ride["id"]
    listing = api + "/rides/" + ride["id"]
    assert (
        client.get(api + "/cities?q=Pune").json()["items"][0]["meeting_point"]
        == "Swargate bus stand"
    )
    assert client.get(listing).json()["action"] == "login"
    assert client.get(listing, headers=driver).json()["action"] == "manage"
    assert client.get(listing, headers=passenger).json()["action"] == "reserve"

    def seats():
        route = next(
            item
            for item in client.get(api + "/routes").json()["items"]
            if item["origin"]["id"] == "mysuru"
        )
        assert route["price_minor"] == 30000 and route["departure_date"] == params["departure_date"]
        return route["seats"]

    assert seats() == 2
    library = api + "/me/library"
    profile = {"avatar": "sun", "display_name": "Demo", "bio": "Synthetic bio"}
    assert client.post(api + "/me/profile", headers=driver, json=profile).status_code == 200
    assert not client.get(listing).json()["profile"]["bio"]
    profile["discoverable"] = True
    assert client.post(api + "/me/profile", headers=driver, json=profile).status_code == 200
    assert client.get(listing).json()["profile"]["avatar"] == "sun"
    for action in ("favourite", "remove"):
        assert (
            client.post(
                library, headers=passenger, json={"action": action, "target": ride["id"]}
            ).status_code
            == 200
        )
        assert client.get(listing, headers=passenger).json()["favourite"] == (action == "favourite")
        assert not client.get(library, headers=stranger).json()["rides"]
    assert client.post(library, headers=stranger, json={"action": "invite"}).status_code == 200
    promo = client.get(library, headers=stranger).json()["referral"]
    path = api + "/rides/" + ride["id"] + "/bookings"
    booking = client.post(
        path, headers={**passenger, "Idempotency-Key": uid()}, json={"seats": 1, "promo": promo}
    ).json()
    assert booking["discount"] == 3000
    url = api + "/bookings/" + booking["id"]
    assert seats() == 1
    assert client.get(listing, headers=passenger).json()["action"] == "booking"
    assert client.post(url + "/payment-order", headers=passenger).json()["state"] == "held"
    assert (
        client.post(
            url + "/payment-result", headers=stranger, json={"outcome": "success"}
        ).status_code
        == 404
    )
    assert (
        client.post(
            url + "/payment-result", headers=passenger, json={"outcome": "declined"}
        ).status_code
        == 402
    )
    for _ in range(2):
        assert (
            client.post(
                url + "/payment-result", headers=passenger, json={"outcome": "success"}
            ).json()["state"]
            == "confirmed"
        )

    def interact(headers, action):
        return client.post(
            url + "/interact", headers=headers, json={"action": action, "text": "Test", "score": 4}
        )

    assert interact(stranger, "message").status_code == 404

    def revision(headers):
        return client.get(api + "/me/inbox", headers=headers).json()["revision"]

    assert client.get(api + "/me/events").status_code == 401
    before = revision(driver)
    unrelated = revision(stranger)
    assert interact(passenger, "message").status_code == 200
    assert before != revision(driver) and revision(stranger) == unrelated
    assert (
        client.get(api + "/me/inbox", headers=driver).json()["threads"][0]["messages"][0]["text"]
        == "Test"
    )
    assert interact(driver, "seen").status_code == 200
    assert client.get(api + "/me/inbox", headers=passenger).json()["threads"][0]["messages"][0][
        "seen"
    ]
    assert interact(driver, "typing").status_code == 200
    assert client.get(api + "/me/inbox", headers=passenger).json()["threads"][0]["typing"]
    assert interact(driver, "block").status_code == 200
    assert interact(passenger, "typing").status_code == 403
    assert interact(passenger, "message").status_code == 403
    assert interact(passenger, "rate").status_code == 409
    assert interact(passenger, "report").status_code == 200

    def thread(headers):
        return client.get(api + "/me/inbox", headers=headers).json()["threads"][0]

    assert thread(passenger)["report_status"] == "open"
    assert thread(driver)["report_status"] is None
    assert thread(passenger)["pickup"] == "Station"
    assert client.get(api + "/admin", headers=stranger).status_code == 403
    who = client.get(api + "/me", headers=stranger).json()["id"]
    with dev.connect() as db:
        db.execute("INSERT INTO moderators VALUES(?)", (who,))
        db.execute(
            "UPDATE rides SET departure=?,arrival=? WHERE id=?",
            (
                (now() - timedelta(days=2)).isoformat(),
                (now() - timedelta(days=1)).isoformat(),
                ride["id"],
            ),
        )

    def change(who, action, **rest):
        return client.post(listing + "/journey", headers=who, json={"action": action, **rest})

    assert change(passenger, "start").status_code == 404
    assert change(driver, "start").status_code == 200
    assert change(driver, "complete").status_code == 409
    assert change(driver, "board", booking_id=booking["id"]).status_code == 422
    code = client.get(api + "/me/bookings", headers=passenger).json()["items"][0]["code"]
    assert change(driver, "board", booking_id=booking["id"], code=code).status_code == 200
    assert change(driver, "complete").status_code == 200
    assert change(driver, "complete").status_code == 409
    assert interact(passenger, "rate").status_code == 200
    assert interact(passenger, "rate").status_code == 409
    report = client.get(api + "/admin", headers=stranger).json()["reports"][0]["id"]

    def payouts(headers):
        return client.get(api + "/me/payouts", headers=headers).json()["items"]

    assert not payouts(passenger)
    assert payouts(driver)[0]["status"] == "review"
    settle = api + "/admin/settle/" + booking["id"]
    assert client.post(settle, headers=stranger).status_code == 409
    assert client.post(api + "/admin/resolve/" + report, headers=stranger).status_code == 200
    assert thread(passenger)["report_status"] == "resolved"
    assert payouts(driver)[0]["status"] == "ready"
    assert client.post(settle, headers=stranger).status_code == 200
    assert payouts(driver)[0]["status"] == "recorded"
    assert payouts(driver)[0]["amount"] == 27450
    metrics = client.get(api + "/admin/operations", headers=stranger).json()["metrics"]
    assert metrics == {"earned": 2550, "gross": 27000, "confirmed": 1}
    assert client.post(settle, headers=stranger).status_code == 409
    another = client.post(api + "/rides", headers=driver, json=offer).json()["id"]
    public = client.get(api + "/rides/" + another).json()["profile"]
    assert public["completed"] == 1 and public["reviews"] == [{"score": 4, "comment": "Test"}]
    reward_url = api + "/rides/" + another + "/bookings"

    def redeem():
        return client.post(
            reward_url,
            headers={**stranger, "Idempotency-Key": uid()},
            json={"seats": 1, "promo": "THANKS"},
        )

    earned = redeem()
    assert earned.status_code == 201 and earned.json()["discount"] == 3000
    assert redeem().status_code == 409


def test_twilio_bindings(client, monkeypatch):
    from urllib.parse import parse_qs

    from app.market import verification

    config = client.app.state.settings
    first = register(client)
    second = register(client)
    config.verify_account_id = client.get("/api/v1/me", headers=first).json()["id"]
    config.verification_mode = "twilio"
    config.verify_email_to = SecretStr("recipient@example.test")
    config.verify_sms_to = SecretStr("+919000000000")
    config.twilio_verify_service_sid = "VA" + "1" * 32
    config.twilio_api_key_sid = "SK" + "2" * 32
    config.twilio_api_key_secret = SecretStr("test-secret")
    calls = []

    def fake(host, path, key, secret, body, mime):
        assert host == "verify.twilio.com"
        assert config.twilio_verify_service_sid in path
        form = parse_qs(body.decode())
        calls.append(form)
        if path.endswith("/Verifications"):
            return {"sid": "VE" + "3" * 32, "status": "pending", "channel": form["Channel"][0]}
        assert path.endswith("/VerificationCheck")
        assert form["VerificationSid"] == ["VE" + "3" * 32]
        return {"sid": "VE" + "3" * 32, "status": "approved", "valid": form["Code"] == ["012345"]}

    monkeypatch.setattr(verification, "request", fake)
    path = "/api/v1/auth/challenge"
    for purpose, channel, address in [
        ("email", "email", "recipient@example.test"),
        ("phone", "sms", "+919000000000"),
    ]:
        data = {"purpose": purpose}
        assert client.post(path, headers=second, json=data).status_code == 503
        result = client.post(path, headers=first, json=data)
        assert result.json() == {"sent": True, "delivery": channel, "expires_in": 600}
        assert calls[-1] == {"To": [address], "Channel": [channel]}
        assert client.post(path, headers=first, json=data).status_code == 429
        data["code"] = "000000"
        assert client.post(path, headers=first, json=data).json() == {"verified": False}
        data["code"] = "012345"
        assert client.post(path, headers=first, json=data).json() == {"verified": True}
        assert client.post(path, headers=first, json=data).json() == {"verified": False}
        result = client.get("/api/v1/me/settings", headers=first)
        assert result.json()[purpose + "_verified"]
        assert address not in result.text
    assert len(calls) == 6
    config.verify_email_to = SecretStr("changed@example.test")
    assert not client.get("/api/v1/me/settings", headers=first).json()["email_verified"]
    config.verification_mode = "local"
    assert not client.get("/api/v1/me/settings", headers=first).json()["phone_verified"]


@pytest.mark.parametrize("delayed", [False, True])
def test_test_mode_gateway(client, monkeypatch, delayed):
    import hmac
    import json
    from datetime import timedelta

    from app.market import payments
    from app.market.contracts import now

    config = client.app.state.settings
    config.payment_mode = "razorpay_test"
    config.razorpay_key_secret = SecretStr("test-secret")
    config.razorpay_key_id = "rzp_live_invalid"
    passenger = register(client)
    ride = client.get("/api/v1/rides").json()["items"][0]
    booking = client.post(
        "/api/v1/rides/" + ride["id"] + "/bookings",
        headers={**passenger, "Idempotency-Key": uid()},
        json={"seats": 1},
    ).json()
    base = "/api/v1/bookings/" + booking["id"]
    amount = booking["total"]["amount_minor"]
    fee = 0
    if delayed:
        fee = amount // 10
        with dev.connect() as conn:
            conn.execute(
                "UPDATE rides SET fee_bps=1000,departure=? WHERE id=?",
                ((now() + timedelta(hours=2)).isoformat(), ride["id"]),
            )
    order = "order_TestOnly"
    payment = "pay_TestOnly"
    calls = []

    def fake(host, path, key, secret, body):
        assert key == "rzp_test_example" and host == "api.razorpay.com"
        calls.append(path)
        common = {"currency": "INR", "amount": amount}
        if path == "/v1/orders":
            assert json.loads(body) == {**common, "receipt": booking["id"]}
            return {**common, "id": order}
        if path == "/v1/orders/" + order + "/payments":
            return {
                "items": [
                    {
                        **common,
                        "order_id": order,
                        "id": payment,
                        "status": "captured",
                        "captured": True,
                    }
                ]
            }
        if path.endswith("/refund"):
            assert json.loads(body) == {"amount": amount - fee}
            if delayed:
                raise payments.Problem(502, "Simulated timeout")
            return {**common, "payment_id": payment, "status": "processed"}
        assert path == "/v1/payments/" + payment
        return {**common, "id": payment, "order_id": order, "captured": True, "status": "captured"}

    monkeypatch.setattr(payments, "request", fake)

    def submit(action, data=None):
        return client.post(base + "/" + action, headers=passenger, json=data or {})

    assert submit("payment-order").status_code == 503
    assert calls == []
    config.razorpay_key_id = "rzp_test_example"
    for _ in range(2):
        r = submit("payment-order")
        assert r.json()["order_id"] == order
        assert "test-secret" not in r.text
        assert r.json()["state"] == "held"
    assert calls == ["/v1/orders"]
    assert submit("payment-result", {"outcome": "success"}).status_code == 422
    data = {
        "razorpay_payment_id": payment,
        "razorpay_order_id": order,
        "razorpay_signature": "a" * 64,
    }
    assert submit("payment-result", data).status_code == 403
    data["razorpay_signature"] = hmac.digest(
        b"test-secret", (order + "|" + payment).encode(), "sha256"
    ).hex()
    for _ in range(2):
        assert submit("payment-result", data).json()["state"] == "confirmed"
    assert submit("payment-status").json()["state"] == "confirmed"
    for _ in range(2):
        expected = "refund_pending" if delayed else "refunded"
        assert submit("cancel", {"expected_fee": fee}).json()["state"] == expected
    if delayed:
        config.razorpay_webhook_secret = SecretStr("fixture")

        def callback(value):
            entity = {
                "payment_id": payment,
                "currency": "INR",
                "amount": value,
                "status": "processed",
            }
            raw = json.dumps(
                {"event": "refund.processed", "payload": {"refund": {"entity": entity}}}
            ).encode()
            sig = hmac.digest(b"fixture", raw, "sha256").hex()
            return client.post(
                "/api/v1/webhooks/razorpay", content=raw, headers={"X-Razorpay-Signature": sig}
            ).status_code

        assert callback(amount) == 409
        assert callback(amount - fee) == callback(amount - fee) == 204
        assert submit("cancel").json()["state"] == "refunded"
    assert calls.count("/v1/payments/pay_TestOnly/refund") == 1


def test_local_limits(client):
    user = register(client)
    url = "/api/v1/auth/challenge"
    data = {"purpose": "phone"}
    code = client.post(url, headers=user, json=data).json()["demo_code"]
    assert client.post(url, headers=user, json=data).status_code == 429
    for _ in range(5):
        data["code"] = "000001" if code != "000001" else "000002"
        assert not client.post(url, headers=user, json=data).json()["verified"]
    data["code"] = code
    assert not client.post(url, headers=user, json=data).json()["verified"]


def test_route_estimate(client, monkeypatch):
    import json

    from app.market import directions

    user = register(client)
    ride = client.get("/api/v1/rides").json()["items"][0]
    url = "/api/v1/rides/" + ride["id"] + "/estimate"
    assert client.post(url, headers=user).status_code == 503
    client.app.state.settings.google_maps_server_key = SecretStr("test-key")
    assert client.post(url).status_code == 401

    def fake(host, path, username, password, body, extra):
        assert host == "routes.googleapis.com"
        assert username is password is None
        assert extra["X-Goog-Api-Key"] == "test-key"
        assert "driver" not in json.loads(body)
        assert json.loads(body)["origin"]["address"].endswith(", India")
        return {"routes": [{"distanceMeters": 150000, "duration": "9200s"}]}

    monkeypatch.setattr(directions, "request", fake)
    assert client.post(url, headers=user).json() == {"meters": 150000, "seconds": 9200}


def test_hosted_driver_verification(client, monkeypatch):
    import hmac
    import json

    from app.market import provider_http

    driver, other = register(client), register(client)
    api = "/api/v1/me"
    start = api + "/verifications"

    def me():
        return client.get(api, headers=driver).json()

    assert client.post(start, headers=driver).status_code == 201
    settings = client.app.state.settings
    settings.hyperverge_account_id = me()["id"]
    settings.identity_mode = "hyperverge_test"
    assert not me()["verified"]
    assert client.post(start, headers=other).status_code == 403
    assert client.post(start, headers=driver).status_code == 503
    settings.hyperverge_app_id = "test"
    settings.hyperverge_app_key = SecretStr("dummy-key")
    settings.hyperverge_workflow_id = "test-workflow"
    settings.hyperverge_link_host = "test.hyperverge.co"
    key = uid()
    settings.hyperverge_webhook_secret = SecretStr(key)
    url = "https://test.hyperverge.co.evil.test/kyc"

    def provider(host, path, user, password, body, extra):
        assert host == "ind.idv.hyperverge.co" and path == "/v1/link-kyc/start"
        assert extra == {"appId": "test", "appKey": "dummy-key"}
        data = json.loads(body)
        assert len(data.pop("transactionId")) == 32
        assert data == {"workflowId": "test-workflow", "expiry": 30}
        return {"status": "success", "result": {"startKycUrl": url}}

    monkeypatch.setattr(provider_http, "request", provider)
    assert client.post(start, headers=driver).status_code == 502
    url = "https://test.hyperverge.co/kyc"

    def issue():
        result = client.post(start, headers=driver)
        assert result.status_code == 201, result.text
        assert result.json()["url"] == url
        return result.json()["reference"]

    ref = issue()
    assert me()["identity"]["state"] == "pending"
    assert client.post(start, headers=driver, json={"verified": True}).status_code == 409
    assert "reference" not in client.get(api, headers=other).json()["identity"]

    def send(state, reference, valid=True):
        raw = json.dumps({"reference": reference, "state": state}).encode()
        sig = hmac.digest(key.encode(), raw, "sha256").hex()
        return client.post(
            "/api/v1/webhooks/identity-relay",
            content=raw if valid else raw + b" ",
            headers={"X-HumSafar-Signature": sig, "Origin": "https://relay.example.test"},
        ).status_code

    assert send("approved", ref, False) == 403
    assert send("invalid", ref) == 400
    assert not me()["verified"]
    with dev.connect() as db:
        db.execute("UPDATE driver_checks SET expires='2020-01-01T00:00:00+00:00'")
    assert me()["identity"]["state"] == "expired"
    assert send("approved", ref) == 204 and not me()["verified"]
    ref = issue()
    assert send("declined", ref) == 204
    final = issue()
    assert send("approved", ref) == 204 and not me()["verified"]
    assert send("review", final) == 204
    assert me()["identity"]["state"] == "review"
    for state in ("approved", "approved", "declined"):
        assert send(state, final) == 204
        assert me()["verified"]
    with dev.connect() as db:
        assert (
            db.execute(
                "SELECT COUNT(*) FROM notices WHERE owner=?", (settings.hyperverge_account_id,)
            ).fetchone()[0]
            == 3
        )
    settings.hyperverge_workflow_id = "other"
    assert not me()["verified"]


def test_legs_approval_changes_and_refund(client):
    from datetime import timedelta

    from app.market.contracts import now

    driver, a, b = [register(client) for _ in range(3)]
    api = "/api/v1"
    client.app.state.settings.cancellation_fee_bps = 1000
    client.post(api + "/me/verifications", headers=driver)
    ts = now()

    def stop(name, h):
        return {
            "city_id": name,
            "meeting_point": "Station",
            "timestamp": (ts + timedelta(hours=h)).isoformat(),
        }

    offer = {
        "origin": stop("pune", 3),
        "destination": stop("delhi", 20),
        "via": [stop("mumbai", 7)],
        "price_minor": 20001,
        "total_seats": 1,
        "model": "Demo",
        "color": "Blue",
        "luggage": "Bag",
        "approval": True,
        "repeat_weeks": 1,
    }
    watch = {"action": "watch", "origin": "mumbai", "destination": "delhi"}
    assert client.post(api + "/me/library", headers=a, json=watch).status_code == 200
    ride = client.post(api + "/rides", headers=driver, json=offer).json()
    assert client.get(api + "/me/inbox", headers=a).json()["unread"] == 2
    assert not client.get(api + "/me/inbox", headers=b).json()["unread"]
    path = api + "/rides/" + ride["id"]
    assert len(client.get(api + "/me/rides", headers=driver).json()["items"]) == 2

    def reserve(who, first, last):
        return client.post(
            path + "/bookings",
            headers={**who, "Idempotency-Key": uid()},
            json={"seats": 1, "numbers": [1], "first_leg": first, "last_leg": last},
        )

    def decision(booking, action):
        return client.post(
            path + "/journey", headers=driver, json={"action": action, "booking_id": booking["id"]}
        )

    first = reserve(a, 0, 1).json()
    assert first["state"] == "requested" and first["total"]["amount_minor"] == 10000
    assert reserve(b, 0, 2).status_code == 409
    query = {
        "origin_city_id": "mumbai",
        "destination_city_id": "delhi",
        "departure_date": ride["via"][0]["timestamp"][:10],
    }
    segment = next(
        i for i in client.get(api + "/rides", params=query).json()["items"] if i["id"] == ride["id"]
    )
    assert segment["segment"] == "1-2" and segment["price_per_seat"]["amount_minor"] == 10001
    second = reserve(b, 1, 2).json()
    assert decision(second, "reject").status_code == 200
    assert decision(second, "accept").status_code == 409
    booking = api + "/bookings/" + first["id"]
    assert client.post(booking + "/payment-order", headers=a).status_code == 409
    assert decision(first, "accept").status_code == 200
    assert client.post(booking + "/payment-order", headers=a).status_code == 200
    assert (
        client.post(booking + "/payment-result", headers=a, json={"outcome": "success"}).status_code
        == 200
    )
    edit = {
        "departure": stop("pune", 4)["timestamp"],
        "seats": 2,
        "pickup": "Museum",
        "price_minor": 40000,
    }
    assert client.post(path + "/edit", headers=b, json=edit).status_code == 404
    assert client.post(path + "/edit", headers=driver, json=edit).status_code == 200
    current = client.get(api + "/me/bookings", headers=a).json()["items"][0]
    assert (
        current["total"] == first["total"]
        and current["ride"]["destination"]["city"]["id"] == "mumbai"
    )
    assert current["quote"] == 1000
    assert client.post(booking + "/cancel", headers=a, json={"expected_fee": 0}).status_code == 409
    assert client.post(booking + "/cancel", headers=a).status_code == 409
    assert (
        client.post(booking + "/cancel", headers=a, json={"expected_fee": 1000}).json()["fee"]
        == 1000
    )
    assert client.get(path).json()["available_seats"] == 2


def test_member_library_and_operations(client):
    api = "/api/v1"
    me, mod = register(client), register(client)

    def account(h):
        return client.get(api + "/me", headers=h).json()["id"]

    owner = account(me)
    with dev.connect() as db:
        db.execute("INSERT INTO moderators VALUES(?)", (account(mod),))
    assert client.get(api + "/admin/operations", headers=me).status_code == 403
    assert client.get(api + "/admin/operations", headers=mod).json()["metrics"]["gross"] == 0
    library = api + "/me/library"
    for _ in range(2):
        assert (
            client.post(
                library,
                headers=me,
                json={"action": "watch", "origin": "pune", "destination": "delhi"},
            ).status_code
            == 200
        )
    saved = client.get(library, headers=me).json()
    assert len(saved["routes"]) == 1 and len(saved["sessions"]) == 1
    assert not client.get(library, headers=mod).json()["routes"]
    assert (
        client.post(
            library, headers=me, json={"action": "revoke", "target": saved["sessions"][0]["key"]}
        ).status_code
        == 404
    )
    access = api + "/admin/access"
    assert (
        client.post(access, headers=me, json={"action": "ban", "target": account(mod)}).status_code
        == 403
    )
    assert (
        client.post(access, headers=mod, json={"action": "suspend", "target": owner}).status_code
        == 200
    )
    assert client.get(library, headers=me).status_code == 401
    assert (
        client.post(access, headers=mod, json={"action": "restore", "target": owner}).status_code
        == 200
    )
    assert (
        client.get(api + "/admin/operations", headers=mod).json()["events"][0]["action"]
        == "restore"
    )


def test_rewards_and_limits(client):
    api = "/api/v1"
    owner, buyer = register(client), register(client)
    client.post(api + "/me/library", headers=owner, json={"action": "invite"})
    code = client.get(api + "/me/library", headers=owner).json()["referral"]
    ride = client.get(api + "/rides").json()["items"][0]

    def reserve(who, promo):
        return client.post(
            api + "/rides/" + ride["id"] + "/bookings",
            headers={**who, "Idempotency-Key": uid()},
            json={"seats": 1, "promo": promo},
        )

    assert reserve(owner, code).status_code == 422
    assert reserve(buyer, "THANKS").status_code == 409
    booking = reserve(buyer, code).json()
    assert booking["discount"] == ride["price_per_seat"]["amount_minor"] // 10
    assert (
        booking["total"]["amount_minor"] + booking["discount"]
        == ride["price_per_seat"]["amount_minor"]
    )
    assert client.post(api + "/webhooks/identity-relay", content=b"x" * 262145).status_code == 413
    for _ in range(10):
        client.app.state.limits.check("login", "fake@example.test", 10)
    assert (
        client.post(
            api + "/auth/login", json={"email": "fake@example.test", "password": "synthetic123"}
        ).status_code
        == 429
    )


def test_restore_drill(client, tmp_path):
    import sqlite3
    from contextlib import closing

    register(client)
    snapshot = dev.checkpoint()
    assert snapshot.is_file() and dev.checkpoint() is None
    register(client)
    assert dev.check_restore(snapshot) == 9
    with closing(sqlite3.connect(snapshot)) as old, closing(dev.connect()) as active:
        assert active.execute("SELECT COUNT(*) FROM accounts").fetchone()[0] == 3
        assert old.execute("SELECT COUNT(*) FROM accounts").fetchone()[0] == 2
    with pytest.raises(ValueError):
        dev.check_restore(tmp_path / "missing.sqlite3")


def test_competing_retries(client):
    ride = client.get("/api/v1/rides").json()["items"][0]
    path = "/api/v1/rides/" + ride["id"]
    users = [{**register(client), "Idempotency-Key": uid()} for _ in range(3)]
    barrier = Barrier(12)

    def submit(n):
        barrier.wait(timeout=15)
        return client.post(
            path + "/bookings", headers=users[n % 3], json={"seats": 1, "numbers": [2]}
        )

    with ThreadPoolExecutor(12) as pool:
        results = list(pool.map(submit, range(12)))
    assert sorted(r.status_code for r in results) == [201] * 4 + [409] * 8
    assert len({r.json()["id"] for r in results if r.status_code == 201}) == 1
    assert client.get(path).json()["available_seats"] == 2


def test_approval_expiry_verified_riders_and_absence(client, monkeypatch):
    from datetime import timedelta

    from app.market import journey
    from app.market.contracts import now

    driver, passenger = register(client), register(client)
    ride = client.get("/api/v1/rides").json()["items"][0]
    path = "/api/v1/rides/" + ride["id"]
    with dev.connect() as db:
        driver_id = client.get("/api/v1/me", headers=driver).json()["id"]
        db.execute(
            "UPDATE rides SET driver_id=?,approval=true,verified_only=true WHERE id=?",
            (driver_id, ride["id"]),
        )
        departure = db.execute("SELECT departure FROM rides WHERE id=?", (ride["id"],)).fetchone()[
            0
        ]

    def reserve():
        return client.post(
            path + "/bookings", headers={**passenger, "Idempotency-Key": uid()}, json={"seats": 1}
        )

    def change(action, booking):
        return client.post(
            path + "/journey", headers=driver, json={"action": action, "booking_id": booking}
        ).status_code

    assert reserve().status_code == 403
    for purpose in ("email", "phone"):
        url = "/api/v1/auth/challenge"
        data = {"purpose": purpose}
        code = client.post(url, headers=passenger, json=data).json()["demo_code"]
        assert client.post(url, headers=passenger, json={**data, "code": code}).json()["verified"]
    first = reserve().json()["id"]
    with dev.connect() as db:
        db.execute(
            "UPDATE bookings SET expires=? WHERE id=?",
            ((now() - timedelta(minutes=1)).isoformat(), first),
        )
    assert change("accept", first) == 409
    assert client.get(path).json()["available_seats"] == ride["available_seats"]
    second = reserve().json()["id"]
    assert change("accept", second) == 200
    pay = "/api/v1/bookings/" + second
    assert client.post(pay + "/payment-order", headers=passenger).status_code == 200
    assert (
        client.post(
            pay + "/payment-result", headers=passenger, json={"outcome": "success"}
        ).status_code
        == 200
    )
    assert change("start", second) == 409
    monkeypatch.setattr(journey, "now", lambda: departure)
    assert change("start", second) == 200
    assert change("absent", second) == 409
    monkeypatch.setattr(journey, "now", lambda: departure + timedelta(minutes=15))
    assert change("absent", second) == 200 and change("absent", second) == 409
    assert change("complete", second) == 409
    assert (
        client.get("/api/v1/me/bookings", headers=passenger).json()["items"][0]["boarding"]
        == "no_show"
    )

    with dev.connect() as conn:
        conn.execute("INSERT INTO moderators VALUES(?)", (driver_id,))
    flags = client.get("/api/v1/admin/operations", headers=driver).json()["flags"]
    assert [(f["id"], f["boarding"]) for f in flags] == [(second, "no_show")]

    mod, other = register(client), register(client)
    for who in [mod, other]:
        owner = client.get("/api/v1/me", headers=who).json()["id"]
        with dev.connect() as db:
            db.execute("INSERT INTO moderators VALUES(?)", (owner,))

    def report(action):
        return client.post(
            pay + "/interact", headers=passenger, json={"action": action, "text": "Fixture"}
        ).status_code

    assert report("report") == 200
    case = client.get("/api/v1/admin", headers=mod).json()["reports"][0]["id"]

    def decide(who, act):
        return client.post("/api/v1/admin/" + act + "/" + case, headers=who).status_code

    assert decide(driver, "correct") == 404
    assert decide(mod, "resolve") == 409
    assert decide(mod, "uphold") == 200
    assert report("appeal") == 200
    assert decide(mod, "correct") == 409
    assert decide(other, "correct") == 200
    assert report("appeal") == 409
    assert (
        client.get("/api/v1/me/bookings", headers=passenger).json()["items"][0]["boarding"]
        == "aboard"
    )


def test_account_match(client):
    a, b, mod, other = [register(client) for _ in range(4)]
    api = "/api/v1/"
    for who in (mod, other):
        owner = client.get(api + "me", headers=who).json()["id"]
        with dev.connect() as db:
            db.execute("INSERT INTO moderators VALUES(?)", (owner,))
    for who in (a, b):
        client.post(
            api + "me/vehicles",
            headers=who,
            json={"model": "Demo", "color": "red", "luggage": "Bag"},
        )
    pair = client.get(api + "admin/operations", headers=mod).json()["pairs"][0]

    def decide(who, decision):
        return client.post(
            api + "admin/pairs",
            headers=who,
            json={"first": pair["first_id"], "second": pair["second_id"], "decision": decision},
        ).status_code

    assert decide(a, "dismiss") == 403
    assert decide(mod, "escalate") == 200
    from datetime import timedelta

    from app.market import retention

    engine = client.app.state.dependencies.database
    retention.purge(engine, retention.now() + timedelta(days=91))
    assert decide(mod, "clear") == 409
    assert decide(other, "clear") == 200
    assert not client.get(api + "admin/operations", headers=mod).json()["pairs"]
    assert client.get(api + "me", headers=a).status_code == 200

    retention.purge(engine, retention.now() + timedelta(days=89))
    assert not client.get(api + "admin/operations", headers=mod).json()["pairs"]
    retention.purge(engine, retention.now() + timedelta(days=91))
    assert client.get(api + "admin/operations", headers=mod).json()["pairs"]
    with dev.connect() as db:
        assert not db.execute("SELECT 1 FROM activity WHERE action LIKE 'pair_%'").fetchone()


def test_revoke_another_session(client):
    api = "/api/v1"
    credentials = {"email": uid() + "@example.test", "password": uid()}
    assert (
        client.post(
            api + "/auth/register", json={**credentials, "display_name": "Demo"}
        ).status_code
        == 201
    )
    original = {"Cookie": "humsafar_session=" + client.cookies["humsafar_session"]}
    client.cookies.clear()
    assert client.post(api + "/auth/login", json=credentials).status_code == 200
    sessions = client.get(api + "/me/library").json()["sessions"]
    target = next(s["key"] for s in sessions if not s["current"])
    assert (
        client.post(api + "/me/library", json={"action": "revoke", "target": target}).status_code
        == 200
    )
    assert client.get(api + "/me", headers=original).status_code == 401
    assert client.get(api + "/me").status_code == 200


def test_auth_throttle_outage_redaction(client, monkeypatch, caplog):
    from unittest.mock import Mock

    from redis.exceptions import RedisError

    broken = Mock()
    broken.pipeline.side_effect = RedisError("fixture-internal-secret")
    monkeypatch.setattr(client.app.state.dependencies, "redis", broken)
    result = client.post(
        "/api/v1/auth/login",
        json={"email": "fixture@example.test", "password": "fixture-throwaway"},
    )
    assert result.status_code == 503
    assert not client.cookies.get("humsafar_session")
    assert result.headers["cache-control"] == "no-store"
    for private in ("fixture-internal-secret", "fixture-throwaway", "fixture@example.test"):
        assert private not in result.text + caplog.text


def test_photo_and_contacts(client):
    import base64

    me, friend, other = [register(client) for _ in range(3)]
    api = "/api/v1/"

    def send(who, path, action, **data):
        return client.post(api + "me/" + path, headers=who, json={"action": action, **data})

    def panel(who):
        return client.get(api + "me/safety", headers=who).json()

    moderator = client.get(api + "me", headers=other).json()["id"]
    with dev.connect() as conn:
        conn.execute("INSERT INTO moderators VALUES(?)", (moderator,))
    assert send(me, "photo", "upload", pixels="HTML", consent=True).status_code == 422
    pixels = base64.b64encode(b"\x70\x90\x80" * 16384).decode()
    assert send(me, "photo", "upload", pixels=pixels).status_code == 422

    def queue():
        return client.get(api + "admin/operations", headers=other).json()["photos"]

    for person in (me, friend):
        assert send(person, "photo", "upload", pixels=pixels, consent=True).status_code == 200
        rev = queue()[0]["revision"]
        assert send(person, "photo", "approve", revision=rev).status_code == 403
        assert send(other, "photo", "approve", revision=rev).status_code == 200
        assert send(other, "photo", "reject", revision=rev).status_code == 409
        assert panel(person)["photo"]["image"].startswith("data:image/png;base64,")
    case = client.get(api + "admin/operations", headers=other).json()["pairs"][0]
    assert case["evidence"] == "same_photo"
    pair = {"first": case["first_id"], "second": case["second_id"], "decision": "escalate"}
    assert client.post(api + "admin/pairs", headers=other, json=pair).status_code == 200
    assert send(me, "photo", "delete").status_code == 200 and not panel(me)["photo"]
    saved = client.get(api + "admin/operations", headers=other).json()["pairs"][0]
    assert saved["decision"] == "escalate" and saved["evidence"] == "same_photo"
    assert send(me, "contact", "invite").status_code == 422
    code = send(me, "contact", "invite", consent=True).json()["code"]
    assert send(me, "contact", "accept", code=code, consent=True).status_code == 409
    assert send(friend, "contact", "accept", code=code, consent=True).status_code == 200
    assert send(other, "contact", "accept", code=code, consent=True).status_code == 409
    link = panel(me)["links"][0]["id"]
    ride = client.get(api + "rides").json()["items"][0]
    b = client.post(
        api + "rides/" + ride["id"] + "/bookings",
        headers={**me, "Idempotency-Key": uid()},
        json={"seats": 1},
    ).json()["id"]

    def share(who):
        return send(who, "contact", "share", consent=True, link=link, booking=b)

    assert share(me).status_code == 409
    assert share(other).status_code == 404
    url = api + "bookings/" + b
    client.post(url + "/payment-order", headers=me)
    client.post(url + "/payment-result", headers=me, json={"outcome": "success"})
    assert share(me).status_code == 200
    trip = panel(friend)["links"][0]["trips"][0]
    assert trip["origin"] == ride["origin"] and trip["id"] is None and "code" not in trip
    assert not panel(other)["links"]
    assert send(friend, "contact", "remove", link=link).status_code == 200
    assert not panel(me)["links"] and not panel(friend)["links"]


def test_browser_push(client):
    from unittest.mock import Mock

    from app.market import community, push

    user = register(client)
    owner = client.get("/api/v1/me", headers=user).json()["id"]
    sender = Mock(public="public")
    client.app.state.sender = sender
    endpoint = "https://fcm.googleapis.com/fcm/send/fixture-id"

    def set_device(action="subscribe", url=endpoint):
        return client.post(
            "/api/v1/me/push", headers=user, json={"action": action, "endpoint": url}
        )

    assert set_device(url="https://localhost:3000/test").status_code == 422
    assert set_device().json()["active"]

    def alert():
        with dev.connect() as conn:
            community.notify(dev.adapter(conn), owner, "Private fixture")

    def send():
        return push.deliver(client.app.state.dependencies.database, sender)

    alert()
    sender.send.return_value = 201
    assert send() and not send()
    sender.send.assert_called_once_with(endpoint)
    assert set_device(url=endpoint + "2").json()["active"]
    assert not set_device("status").json()["active"]
    alert()
    assert send()
    sender.send.assert_called_with(endpoint + "2")
    assert set_device("unsubscribe").json()["active"] is False
    alert()
    assert not send()
    assert set_device().json()["active"]
    alert()
    sender.send.return_value = 410
    assert send() and not set_device("status").json()["active"]
    assert set_device().json()["active"]
    client.post("/api/v1/auth/logout", headers=user)
    alert()
    assert not send()


def test_push_signing(tmp_path, monkeypatch):
    from unittest.mock import Mock

    import pytest

    from app.market import push

    pytest.importorskip("cryptography")
    connection = Mock()
    connection.return_value.getresponse.return_value.status = 201
    monkeypatch.setattr(push, "HTTPSConnection", connection)
    sender = push.Sender(tmp_path / "test.pem", "mailto:demo@example.test")
    assert sender.send("https://fcm.googleapis.com/fcm/send/fixture-id") == 201
    method, path, body, headers = connection.return_value.request.call_args.args
    assert (method, path, body) == ("POST", "/fcm/send/fixture-id", b"")
    assert headers["Authorization"].endswith("k=" + sender.public)
    assert connection.return_value.close.called


def test_city_provider(client, monkeypatch):
    from datetime import timedelta

    from app.market import places
    from app.market.contracts import now

    driver = register(client)
    client.app.state.settings.app_environment = "development"
    api = "/api/v1/"
    assert not client.get(api + "routes").json()["items"]
    assert not client.get(api + "rides").json()["items"]

    def provider(host, path, *args):
        assert host == "geocoding-api.open-meteo.com"
        assert "countryCode=IN" in path and "name=chenn" in path
        row = dict(
            id=123456,
            name="Chennai",
            country_code="IN",
            feature_code="PPLA",
            admin1="Tamil Nadu",
            latitude=13.08,
            longitude=80.27,
        )
        return {
            "results": [
                dict(row, id=66, country_code="US"),
                dict(row, id=77, feature_code="AIRP"),
                row,
            ]
        }

    places.fetch.cache_clear()
    monkeypatch.setattr(places, "request", provider)
    items = client.get(api + "cities?q=Chenn").json()["items"]
    assert [i["id"] for i in items] == ["in-123456"]
    places.fetch.cache_clear()

    def outage(*args):
        raise places.Problem(502, "Unavailable")

    monkeypatch.setattr(places, "request", outage)
    result = client.get(api + "cities?q=Chennai").json()
    assert result["unavailable"] and result["items"] == items
    assert client.get(api + "rides?origin_city_id=in-77").status_code == 422
    client.post(api + "me/verifications", headers=driver)

    def stop(key, h):
        return dict(
            city_id=key, timestamp=(now() + timedelta(hours=h)).isoformat(), meeting_point="Station"
        )

    offer = dict(
        origin=stop("in-123456", 24),
        destination=stop("bengaluru", 30),
        total_seats=3,
        price_minor=45000,
        model="Test",
        color="Red",
        luggage="Bag",
    )
    res = client.post(api + "rides", headers=driver, json=offer)
    assert res.status_code == 201, res.text
    assert client.get(api + "routes").json()["items"][0]["origin"]["name"] == "Chennai"
    params = dict(origin_city_id="in-123456", destination_city_id="bengaluru")
    trips = client.get(api + "rides", params=params).json()["items"]
    assert [r["id"] for r in trips] == [res.json()["id"]]
    assert trips[0]["origin"]["city"]["region"] == "Tamil Nadu"
    assert (
        client.post(
            api + "me/library",
            headers=driver,
            json={"action": "watch", "origin": "in-123456", "destination": "bengaluru"},
        ).status_code
        == 200
    )


def test_mobile_login(client):
    api = "/api/v1/"
    url = api + "auth/otp/"

    def start(purpose="register", phone="0001234567"):
        return client.post(url + "start", json=dict(phone=phone, purpose=purpose))

    def confirm(data, code=None):
        return client.post(
            url + "confirm",
            json=dict(
                ticket=data["ticket"], code=code or data["test_code"], display_name="Test Rider"
            ),
        )

    assert start(phone="9876543210").status_code == 422
    first = start().json()
    assert start().status_code == 429
    wrong = "111111" if first["test_code"] != "111111" else "222222"
    for _ in range(5):
        assert confirm(first, wrong).status_code == 401
    assert confirm(first).status_code == 401
    second = start(phone="0001234568").json()
    user = confirm(second)
    assert user.status_code == 200, user.text
    assert client.get(api + "me/settings").json()["mobile_linked"]
    assert confirm(second).status_code == 401
    client.post(api + "auth/logout")
    with dev.connect() as db:
        db.execute("DELETE FROM mobile_codes")
    login = start("login", "+910001234568").json()
    assert confirm(login).json()["id"] == user.json()["id"]
    client.post(api + "auth/logout")
    assert start("link", "0001234569").status_code == 401


def test_mobile_link(client):
    headers = register(client)
    url = "/api/v1/auth/otp/"
    code = client.post(
        url + "start", json={"phone": "0001234567", "purpose": "link"}, headers=headers
    ).json()
    check = {"ticket": code["ticket"], "code": code["test_code"]}
    assert client.post(url + "confirm", json=check, headers=register(client)).status_code == 403
    assert client.post(url + "confirm", json=check, headers=headers).status_code == 200


def test_otp_expiry_and_provider(client, monkeypatch):
    from datetime import timedelta

    from app.market import mobile, verification

    api = "/api/v1/auth/otp/"
    ts = mobile.now()
    data = {"phone": "0001234567", "purpose": "register"}
    first = client.post(api + "start", json=data).json()
    monkeypatch.setattr(mobile, "now", lambda: ts + timedelta(minutes=6))

    def check(ticket, code):
        return client.post(
            api + "confirm", json={"display_name": "Test", "ticket": ticket, "code": code}
        )

    assert check(first["ticket"], first["test_code"]).status_code == 401
    config = client.app.state.settings
    config.verification_mode = "twilio"
    config.twilio_api_key_secret = SecretStr("synthetic")
    config.twilio_api_key_sid = "SK" + "a" * 32
    config.twilio_verify_service_sid = "VA" + "b" * 32
    config.verify_sms_to = SecretStr("+919999999999")
    data["phone"] = "0001234567"

    def provider(config, action, body):
        sid = "VE" + "c" * 32
        to = config.verify_sms_to.get_secret_value()
        if action == "Verifications":
            assert body == {"Channel": "sms", "To": to}
            return dict(status="pending", channel="sms", sid=sid, to=to)
        assert action == "VerificationCheck" and body["VerificationSid"] == sid
        return dict(
            valid=True, status="approved", sid=sid, to=to if body["Code"] == "123456" else ""
        )

    monkeypatch.setattr(verification, "send", provider)
    issued = client.post(api + "start", json=data).json()
    assert "test_code" not in issued
    assert check(issued["ticket"], "111111").status_code == 401
    assert check(issued["ticket"], "123456").status_code == 200
    assert check(issued["ticket"], "123456").status_code == 401


@pytest.mark.parametrize("support", [False, True])
def test_recover_mobile(client, support):
    from app.market import recovery

    url = "/api/v1/auth/"
    email = uid() + "@example.test"
    password = uid()
    member = client.post(
        url + "register", json=dict(email=email, password=password, display_name="Legacy")
    ).json()
    prev = {"Cookie": "humsafar_session=" + client.cookies["humsafar_session"]}
    client.cookies.clear()
    data = dict(email=email, phone="0007654321", purpose="recover", support=support, proof=uid())
    assert client.post(url + "otp/start", json=data).status_code == 403
    if support:
        with dev.connect() as conn:
            data["proof"] = recovery.issue(dev.adapter(conn), member["id"])
    else:
        data["proof"] = password
    issued = client.post(url + "otp/start", json=data).json()
    assert "humsafar_session" not in client.cookies
    answer = dict(ticket=issued["ticket"], code=issued["test_code"])
    assert client.post(url + "otp/confirm", json=answer).json()["id"] == member["id"]
    assert client.get("/api/v1/me/settings").json()["mobile_linked"]
    assert client.post(url + "otp/confirm", json=answer).status_code == 401
    client.cookies.clear()
    assert client.get("/api/v1/me", headers=prev).status_code == 401
    data["phone"] = "0007654322"
    assert client.post(url + "otp/start", json=data).status_code == 403
    with dev.connect() as conn:
        assert not conn.execute(
            "SELECT 1 FROM challenges WHERE purpose='mobile-recovery'"
        ).fetchone()
        assert (
            conn.execute("SELECT password_hash FROM accounts WHERE email=?", (email,)).fetchone()[0]
            == "!"
        )


def test_twilio_recovery_transport(client, monkeypatch):
    from urllib.parse import parse_qs

    from app.market import verification
    from app.market.accounts import Problem

    api = "/api/v1/auth/"
    password = uid()
    email = "returning@example.test"
    member = client.post(
        api + "register", json=dict(email=email, password=password, display_name="Legacy")
    ).json()
    client.cookies.clear()
    config = client.app.state.settings
    config.verification_mode = "twilio"
    assert client.get(api + "otp/mode").json() == {"local": False, "sandbox": True}
    data = dict(phone="0001234567", email=email, proof=password, purpose="recover")
    assert client.post(api + "otp/start", json=data).status_code == 503
    config.twilio_api_key_sid = "SK" + "a" * 32
    config.twilio_api_key_secret = SecretStr("fixture")
    config.twilio_verify_service_sid = "VA" + "b" * 32
    to = "+919999999999"
    config.verify_sms_to = SecretStr(to)
    sid = "VE" + "c" * 32

    def transport(host, path, user, secret, body, mime):
        assert host == "verify.twilio.com"
        assert user == config.twilio_api_key_sid and secret == "fixture"
        assert mime == "application/x-www-form-urlencoded"
        base = f"/v2/Services/{config.twilio_verify_service_sid}/"
        params = parse_qs(body.decode())
        if path == base + "Verifications":
            assert params == {"To": [to], "Channel": ["sms"]}
            return dict(to=to, status="pending", channel="sms", sid=sid)
        assert path == base + "VerificationCheck"
        assert params["VerificationSid"] == [sid]
        if params["Code"] == ["111111"]:
            raise Problem(429, "provider")
        if params["Code"] == ["222222"]:
            raise Problem(502, "provider")
        assert params["Code"] == ["123456"]
        return dict(sid=sid, valid=True, status="approved", to=to)

    monkeypatch.setattr(verification, "request", transport)
    issued = client.post(api + "otp/start", json=data).json()
    assert "test_code" not in issued and to not in str(issued)

    def confirm(code):
        return client.post(api + "otp/confirm", json=dict(ticket=issued["ticket"], code=code))

    assert confirm("111111").status_code == 429
    assert confirm("222222").status_code == 503
    assert not client.cookies
    assert confirm("123456").json()["id"] == member["id"]


def test_recovery_rotation(client):
    from app.market import recovery

    user = register(client)
    owner = client.get("/api/v1/me", headers=user).json()["id"]
    with dev.connect() as conn:
        email = conn.execute("SELECT email FROM accounts WHERE id=?", (owner,)).fetchone()[0]
        first = recovery.issue(dev.adapter(conn), owner)
    url = "/api/v1/auth/otp/"
    data = dict(email=email, phone="0001234567", support=True, proof=first, purpose="recover")
    issued = client.post(url + "start", json=data).json()
    with dev.connect() as conn:
        second = recovery.issue(dev.adapter(conn), owner)
    check = dict(ticket=issued["ticket"], code=issued["test_code"])
    assert client.post(url + "confirm", json=check).status_code == 401
    assert client.post(url + "start", json=data).status_code == 403
    with dev.connect() as conn:
        conn.execute(
            "UPDATE challenges SET expires=? WHERE purpose='mobile-recovery'",
            ("2000-01-01T00:00:00+00:00",),
        )
    assert client.post(url + "start", json={**data, "proof": second}).status_code == 403
