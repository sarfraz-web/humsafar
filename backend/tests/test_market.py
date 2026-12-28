import hmac
import json
import sqlite3
import unittest
from datetime import datetime, timedelta
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from pydantic import ValidationError

from app.market import accounts, bookings, payments, rides
from app.market.accounts import Problem
from app.market.contracts import IST, Login, Offer, Register, Search, now


class Marketplace(unittest.TestCase):
    def setUp(self):
        sqlite3.register_converter("TIMESTAMPTZ", lambda s: datetime.fromisoformat(s.decode()))
        conn = sqlite3.connect(":memory:", detect_types=sqlite3.PARSE_DECLTYPES)
        self.addCleanup(conn.close)
        conn.row_factory = sqlite3.Row
        schema = Path(__file__).parents[1] / "migrations/versions/20261228_0002_market.sql"
        conn.executescript("PRAGMA foreign_keys=ON;" + schema.read_text())

        conn.executescript(schema.with_name("20261228_0003_community.sql").read_text())
        conn.executescript(schema.with_name("20261228_0004_driver_checks.sql").read_text())

        conn.executescript(schema.with_name("20261228_0005_operations.sql").read_text())

        def query(sql, **params):
            return conn.execute(
                sql, {k: v.isoformat() if isinstance(v, datetime) else v for k, v in params.items()}
            )

        self.db = query
        self.driver = {"id": "d", "verified": True}
        self.rider = {"id": "r"}
        for key in ("d", "r", "s"):
            query("INSERT INTO accounts VALUES (:k,:k,:k,'',true,NULL)", k=key)
        tomorrow = (now().astimezone(IST) + timedelta(days=1)).replace(hour=0, minute=15)
        self.data = {
            "origin": {"city_id": "pune", "meeting_point": "A", "timestamp": tomorrow.isoformat()},
            "destination": {
                "city_id": "mumbai",
                "meeting_point": "B",
                "timestamp": (tomorrow + timedelta(hours=3)).isoformat(),
            },
            "total_seats": 2,
            "price_minor": 23456,
            "color": "Blue",
            "model": "SUV",
            "luggage": "Small",
        }
        self.offer = Offer(**self.data)
        self.ride = rides.publish(query, self.driver, self.offer)["id"]

    def hold(self):
        return bookings.reserve(self.db, self.rider, self.ride, 2, "unique-key")

    def test_invitation(self):
        data = Register(email="one@example.test", password="test-pass", display_name="Demo")
        with self.assertRaises(Problem):
            accounts.authenticate(self.db, data, False)
        self.db(
            "INSERT INTO invitations VALUES (:digest,:expires)",
            digest=accounts.digest("sample"),
            expires=now() + timedelta(hours=1),
        )
        data = Register(**data.model_dump(exclude={"invitation"}), invitation="sample")
        accounts.authenticate(self.db, data, False)
        with self.assertRaises(Problem) as error:
            accounts.authenticate(self.db, data, False)
        self.assertEqual(error.exception.status, 403)

    def test_sessions(self):
        data = Register(email="A@example.test", password="test-pass", display_name="Demo")
        token = accounts.authenticate(self.db, data, True)
        user = accounts.profile(self.db, token)
        with self.assertRaises(Problem):
            rides.publish(self.db, user, self.offer)
        with self.assertRaises(Problem):
            accounts.verify_demo(self.db, user, False)
        accounts.verify_demo(self.db, user, True)
        accounts.logout(self.db, token)
        with self.assertRaises(Problem):
            accounts.profile(self.db, token)
        login = Login(email="a@example.test", password="test-pass")
        token = accounts.authenticate(self.db, login, True)
        self.assertTrue(accounts.profile(self.db, token)["verified"])
        with self.assertRaises(Problem):
            accounts.authenticate(self.db, Login(email=login.email, password="incorrect"), True)

    def test_filters_and_validation(self):
        self.assertEqual(rides.search(self.db, Search())["items"][0]["id"], self.ride)
        for query in (Search(passengers=3), Search(origin_city_id="mumbai")):
            self.assertFalse(rides.search(self.db, query)["items"])
        for ts in ("2026-01-01T00:00:00", 12345678):
            self.data["origin"]["timestamp"] = ts
            with self.assertRaises(ValidationError):
                Offer(**self.data)

    def test_capacity_and_ownership(self):
        with self.assertRaises(Problem):
            bookings.reserve(self.db, self.driver, self.ride, 1, "driver-key")
        held = self.hold()
        self.assertEqual(held, self.hold())
        self.assertEqual(held["total"]["amount_minor"], 46912)
        self.assertFalse(rides.search(self.db, Search())["items"])
        with self.assertRaises(Problem):
            bookings.reserve(self.db, {"id": "s"}, self.ride, 1, "other-key")
        with self.assertRaises(Problem):
            bookings.cancel(self.db, self.driver, held["id"], True)
        with self.assertRaises(Problem):
            rides.cancel(self.db, self.driver, self.ride)
        settings = SimpleNamespace(app_environment="test", payment_mode="local_sandbox")
        order = payments.checkout(self.db, self.rider, held["id"], settings)
        self.assertEqual(order["state"], "held")
        paid = payments.complete(
            self.db, self.rider, held["id"], settings, payments.Result(outcome="success")
        )
        self.assertEqual(paid["state"], "confirmed")
        bookings.cancel(self.db, self.rider, held["id"], True)
        self.assertEqual(rides.lookup(self.db, self.ride)["available"], 2)
        rides.cancel(self.db, self.driver, self.ride)
        self.assertFalse(rides.search(self.db, Search())["items"])

    def event(self):
        self.hold()
        self.db("UPDATE bookings SET order_id='ord'")
        entity = {
            "id": "pay",
            "order_id": "ord",
            "amount": 46912,
            "currency": "INR",
            "status": "captured",
        }
        body = json.dumps(
            {
                "event": "payment.captured",
                "payload": {"payment": {"entity": entity}},
            }
        ).encode()
        sig = hmac.digest(b"test", body, "sha256").hex()
        with self.assertRaises(Problem):
            payments.capture(self.db, body + b" ", sig, "test")
        for _ in range(2):
            payments.capture(self.db, body, sig, "test")
        self.assertEqual(len(self.db("SELECT * FROM captures").fetchall()), 1)

    def test_sandbox_order_reuse(self):
        row = self.hold()
        settings = SimpleNamespace(
            app_environment="test",
            payment_mode="razorpay_test",
            razorpay_key_id="rzp_test_example",
            razorpay_key_secret="test",
            razorpay_webhook_secret="test",
        )
        with patch.object(payments, "create_order", return_value="order_test") as provider:
            for _ in range(2):
                result = payments.checkout(self.db, self.rider, row["id"], settings)
                self.assertEqual(result["order_id"], "order_test")
                self.assertEqual(result["state"], "held")
            provider.assert_called_once()

    def test_capture(self):
        self.event()
        self.assertEqual(bookings.mine(self.db, self.rider)["items"][0]["state"], "confirmed")

    def test_refund(self):
        self.event()
        row = bookings.mine(self.db, self.rider)["items"][0]
        result = bookings.cancel(self.db, self.rider, row["id"], False)
        self.assertEqual(result["state"], "refund_pending")
        refund = {
            "payment_id": "pay",
            "currency": "INR",
            "amount": 46912,
            "status": "processed",
        }
        raw = json.dumps(
            {
                "event": "refund.processed",
                "payload": {"refund": {"entity": refund}},
            }
        ).encode()
        sig = hmac.digest(b"test", raw, "sha256").hex()
        for _ in range(2):
            payments.capture(self.db, raw, sig, "test")
        self.assertEqual(bookings.mine(self.db, self.rider)["items"][0]["state"], "refunded")

    def test_late_capture(self):
        self.hold()
        self.db("UPDATE bookings SET expires=:ts", ts=now() - timedelta(seconds=1))
        self.event()
        self.assertTrue(self.db("SELECT review FROM captures").fetchone()[0])
        self.assertEqual(rides.lookup(self.db, self.ride)["available"], 2)
