"""Offline sandbox promotion ledger. Discounts are platform funded."""

from app.market.accounts import Problem
from app.market.contracts import now


def quote(db, owner, driver, code, amount, settings):
    if not code:
        return 0, None
    if (
        settings is None
        or settings.app_environment == "production"
        or settings.payment_mode != "local_sandbox"
        or amount < 1000
    ):
        raise Problem(422, "Offers require a local demo fare of at least INR 10.")
    db("UPDATE accounts SET verified=verified WHERE id=:me", me=owner)
    # A held discount reserves eligibility until it expires. Refunds consume it.
    condition = (
        "(state IN ('confirmed','refund_pending','refunded') OR (state='held' AND expires>:ts))"
    )
    if code == "THANKS":
        earned = db(
            """SELECT COUNT(*) AS n FROM bookings b JOIN rides r ON b.ride_id=r.id
            WHERE b.referrer=:me AND b.state='confirmed' AND b.boarding='aboard'
            AND r.phase='completed'""",
            me=owner,
        ).fetchone()["n"]
        spent = db(
            "SELECT COUNT(*) AS n FROM bookings WHERE rider=:me AND promo='THANKS' AND "
            + condition,
            me=owner,
            ts=now(),
        ).fetchone()["n"]
        if earned <= spent:
            raise Problem(409, "No earned referral credit available.")
        return min(5000, amount // 10), None
    if db("SELECT 1 FROM bookings WHERE rider=:me AND " + condition, me=owner, ts=now()).fetchone():
        raise Problem(409, "This offer is only for your first booking.")
    if code == "RIDE10":
        return min(5000, amount // 10), None
    ref = db("SELECT owner FROM referral_codes WHERE code=:code", code=code).fetchone()
    if not ref or ref["owner"] in (owner, driver):
        raise Problem(422, "Choose a valid referral from another traveller.")
    return min(5000, amount // 10), ref["owner"]
