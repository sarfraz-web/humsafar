import hmac
import json
import re
from typing import Literal

from pydantic import Field

from app.market import bookings
from app.market.accounts import Problem, uid
from app.market.bookings import owned, view
from app.market.community import notify
from app.market.contracts import Input
from app.market.provider_http import request


class Result(Input):
    outcome: Literal["success", "declined"] | None = None
    razorpay_payment_id: str | None = Field(default=None, pattern=r"^pay_[a-zA-Z0-9]{1,64}$")
    razorpay_order_id: str | None = Field(default=None, pattern=r"^order_[a-zA-Z0-9]{1,64}$")
    razorpay_signature: str | None = Field(default=None, pattern=r"^[a-f0-9]{64}$")


def mode(settings):
    if settings.app_environment == "production":
        raise Problem(503, "Sandbox payments are restricted to non-production environments.")
    if settings.payment_mode == "local_sandbox":
        return "local_sandbox"
    if not (
        re.fullmatch(r"rzp_test_[A-Za-z0-9]+", settings.razorpay_key_id or "")
        and settings.razorpay_key_secret
    ):
        raise Problem(503, "Razorpay Test Mode requires a test key and secret.")
    return "razorpay_test"


def api(settings, path, payload=None):
    if mode(settings) != "razorpay_test":
        raise Problem(503, "Razorpay Test Mode is disabled.")
    return request(
        "api.razorpay.com",
        "/v1/" + path,
        settings.razorpay_key_id,
        settings.razorpay_key_secret.get_secret_value(),
        json.dumps(payload).encode() if payload is not None else None,
    )


def create_order(settings, row):
    result = api(
        settings, "orders", {"amount": row["amount"], "currency": "INR", "receipt": row["id"]}
    )
    if (
        result.get("amount") == row["amount"]
        and result.get("currency") == "INR"
        and re.fullmatch(r"order_[a-zA-Z0-9]+", str(result.get("id")))
    ):
        return result["id"]
    raise Problem(502, "Payment service returned an invalid order.")


def confirm(db, row):
    booking = db(
        "UPDATE bookings SET state='confirmed' WHERE id=:id RETURNING *", id=row["id"]
    ).fetchone()
    driver = db("SELECT driver_id FROM rides WHERE id=:id", id=row["ride_id"]).fetchone()
    notify(db, driver["driver_id"], "New confirmed reservation.")
    notify(db, row["rider"], "Your booking is confirmed.")
    return view(booking)


def checkout(db, user, booking_id, settings):
    row = owned(db, user, booking_id)
    state = view(row)["state"]
    if state == "confirmed":
        return view(row)
    if state != "held":
        raise Problem(409, "This hold is no longer active.")
    provider = mode(settings)
    local = provider == "local_sandbox"
    order = row["order_id"]
    if order and order.startswith("local_") != local:
        raise Problem(409, "Payment provider changed. Cancel and reserve again.")
    if (
        order
        and db("SELECT 1 FROM captures WHERE booking_id=:id AND review", id=booking_id).fetchone()
    ):
        raise Problem(409, "A payment is under review. Do not pay again.")
    if not order:
        order = "local_" + uid() if local else create_order(settings, row)
        db("UPDATE bookings SET order_id=:order WHERE id=:id", order=order, id=booking_id)
    if view(row)["state"] != "held":
        raise Problem(409, "This hold expired during checkout.")
    return {
        **view(row),
        "order_id": order,
        "mode": provider,
        "key": None if local else settings.razorpay_key_id,
    }


def complete(db, user, booking_id, settings, data):
    row = owned(db, user, booking_id)
    order = row["order_id"]
    if not order:
        raise Problem(409, "Start checkout first.")
    if mode(settings) == "local_sandbox":
        if not order.startswith("local_") or not data.outcome or data.razorpay_payment_id:
            raise Problem(422, "Select a sandbox outcome.")
        if view(row)["state"] == "confirmed":
            return view(row)
        if view(row)["state"] != "held":
            raise Problem(409, "Hold expired or cancelled.")
        if data.outcome == "declined":
            raise Problem(402, "Sandbox payment declined. Your hold is still active.")
        payment_id = "sandbox_" + order
        amount, currency = row["amount"], row["currency"]
    else:
        payment_id = data.razorpay_payment_id
        if (
            data.outcome
            or data.razorpay_order_id != order
            or not payment_id
            or not data.razorpay_signature
        ):
            raise Problem(422, "Invalid Razorpay checkout details.")
        expected = hmac.digest(
            settings.razorpay_key_secret.get_secret_value().encode(),
            f"{order}|{payment_id}".encode(),
            "sha256",
        ).hex()
        if not hmac.compare_digest(expected, data.razorpay_signature):
            raise Problem(403, "Invalid payment signature.")
        payment = api(settings, "payments/" + payment_id)
        if payment.get("order_id") != order or payment.get("id") != payment_id:
            raise Problem(409, "Payment belongs to a different order.")
        if payment.get("status") != "captured" or payment.get("captured") is not True:
            raise Problem(409, "Payment not captured. Check the booking before retrying.")
        amount, currency = payment.get("amount"), payment.get("currency")
    record(db, row, payment_id, amount, currency)
    return view(owned(db, user, booking_id))


def reconcile(db, user, booking_id, settings):
    row = owned(db, user, booking_id)
    order = row["order_id"]
    if not order or not re.fullmatch("order_[a-zA-Z0-9]+", order):
        raise Problem(409, "No Razorpay test order for this booking.")
    result = api(settings, f"orders/{order}/payments")
    for item in result.get("items", []):
        if not isinstance(item, dict) or item.get("order_id") != order:
            continue
        payment_id = item.get("id")
        if not isinstance(payment_id, str) or not re.fullmatch("pay_[a-zA-Z0-9]+", payment_id):
            continue
        if item.get("status") == "captured" and item.get("captured") is True:
            record(db, row, payment_id, item.get("amount"), item.get("currency"))
            row = owned(db, user, booking_id)
        if (
            item.get("status") in ("captured", "refunded")
            and row["state"] == "refund_pending"
            and item.get("currency") == "INR"
            and item.get("amount_refunded") == row["amount"] - row["fee"]
        ):
            db(
                """UPDATE bookings SET state='refunded' WHERE id=:id AND EXISTS(
                SELECT 1 FROM captures WHERE payment_id=:pid AND booking_id=:id AND NOT review)""",
                id=booking_id,
                pid=payment_id,
            )
    return view(owned(db, user, booking_id))


def cancel(db, user, booking_id, settings, expected_fee=None):
    row = owned(db, user, booking_id)
    result = bookings.cancel(
        db, user, booking_id, settings.app_environment != "production", expected_fee
    )
    # Only the first confirmed -> refund_pending transition may issue a refund.
    if row["state"] != "confirmed" or result["state"] != "refund_pending":
        return result
    capture_row = db(
        """SELECT payment_id FROM captures
        WHERE booking_id=:id AND NOT review""",
        id=booking_id,
    ).fetchone()
    if not capture_row or not re.fullmatch("pay_[A-Za-z0-9]+", capture_row["payment_id"]):
        return result
    payment_id = capture_row["payment_id"]
    try:
        refund = api(
            settings, f"payments/{payment_id}/refund", {"amount": row["amount"] - result["fee"]}
        )
    except Problem:
        # An ambiguous timeout must not restore inventory or trigger an automatic retry.
        return result
    if (
        refund.get("status") == "processed"
        and refund.get("payment_id") == payment_id
        and refund.get("amount") == row["amount"] - result["fee"]
        and refund.get("currency") == "INR"
    ):
        db("UPDATE bookings SET state='refunded' WHERE id=:id", id=booking_id)
        notify(db, user["id"], "Razorpay test refund completed.")
        return {**result, "state": "refunded"}
    return result


def capture(db, raw, signature, secret):
    if not secret:
        raise Problem(503, "Webhook disabled.")
    expected = hmac.digest(secret.encode(), raw, "sha256").hex()
    if not hmac.compare_digest(expected.encode(), signature.encode()):
        raise Problem(401, "Invalid signature.")
    try:
        event = json.loads(raw)
        if event["event"] == "refund.processed":
            refund = event["payload"]["refund"]["entity"]
            if refund["status"] != "processed" or refund["currency"] != "INR":
                raise ValueError
            updated = db(
                """UPDATE bookings SET state='refunded'
                WHERE id=(SELECT booking_id FROM captures WHERE payment_id=:pid AND NOT review)
                AND amount-fee=:amount AND state IN ('refund_pending','refunded') RETURNING id""",
                pid=refund["payment_id"],
                amount=refund["amount"],
            ).fetchone()
            if not updated:
                raise Problem(409, "Refund requires review.")
            return
        if event["event"] != "payment.captured":
            return
        payment = event["payload"]["payment"]["entity"]
        order, payment_id = payment["order_id"], payment["id"]
        if payment["status"] != "captured" or not order or not payment_id:
            raise ValueError
        amount, currency = payment["amount"], payment["currency"]
    except (ValueError, KeyError, TypeError) as exc:
        raise Problem(422, "Invalid payment event.") from exc
    row = db(
        "UPDATE bookings SET seats=seats WHERE order_id=:order RETURNING *",
        order=order,
    ).fetchone()
    if not row:
        raise Problem(409, "Unknown payment order.")
    record(db, row, payment_id, amount, currency)


def record(db, row, payment_id, amount, currency):
    review = amount != row["amount"] or currency != row["currency"] or view(row)["state"] != "held"
    saved = db(
        """INSERT INTO captures VALUES(:pid,:bid,:review)
        ON CONFLICT(payment_id) DO NOTHING RETURNING payment_id""",
        pid=payment_id,
        bid=row["id"],
        review=review,
    ).fetchone()
    if saved and not review:
        confirm(db, row)
