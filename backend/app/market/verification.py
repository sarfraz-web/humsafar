"""Twilio Verify integration. Development recipients are fixed outside the demo UI."""

import hmac
import re
from datetime import timedelta
from urllib.parse import urlencode

from app.market.accounts import Problem
from app.market.contracts import now
from app.market.provider_http import request


def routes(config, owner):
    if config.verification_mode == "local":
        return {"email": "local", "phone": "local"}
    if config.verify_account_id != owner:
        return {"email": "disabled", "phone": "disabled"}
    return {
        "email": "twilio" if config.verify_email_to else "disabled",
        "phone": "twilio" if config.verify_sms_to else "disabled",
    }


def target(config, owner, purpose):
    channel = "sms" if purpose == "phone" else "email"
    mode = routes(config, owner)["phone" if channel == "sms" else "email"]
    to = config.verify_sms_to if channel == "sms" else config.verify_email_to
    if mode != "twilio" or not all(
        (
            to,
            config.twilio_api_key_secret,
            re.fullmatch("SK[a-fA-F0-9]{32}", config.twilio_api_key_sid or ""),
            re.fullmatch("VA[a-fA-F0-9]{32}", config.twilio_verify_service_sid or ""),
        )
    ):
        raise Problem(503, "Verification is unavailable for this account.")
    address = to.get_secret_value()
    pattern = r"\+91[6-9]\d{9}" if channel == "sms" else r"[^@\s]+@[^@\s]+\.[^@\s]+"
    if not re.fullmatch(pattern, address):
        raise Problem(503, "Check the test recipient configuration.")
    return channel, address


def binding(config, owner, channel, address):
    payload = "|".join((config.twilio_verify_service_sid, owner, channel, address))
    return hmac.digest(
        config.twilio_api_key_secret.get_secret_value().encode(), payload.encode(), "sha256"
    ).hex()


def send(config, action, values):
    return request(
        "verify.twilio.com",
        f"/v2/Services/{config.twilio_verify_service_sid}/{action}",
        config.twilio_api_key_sid,
        config.twilio_api_key_secret.get_secret_value(),
        urlencode(values).encode(),
        "application/x-www-form-urlencoded",
    )


def verified(db, config, owner, purpose):
    if routes(config, owner)[purpose] != "twilio":
        return False
    try:
        channel, address = target(config, owner, purpose)
    except Problem:
        return False
    row = db(
        """SELECT digest FROM challenges WHERE owner=:o AND purpose=:p AND expires>:ts""",
        o=owner,
        p="verified:" + purpose,
        ts=now(),
    ).fetchone()
    return bool(
        row and hmac.compare_digest(row["digest"], binding(config, owner, channel, address))
    )


def verify(db, config, owner, data):
    channel, address = target(config, owner, data.purpose)
    fingerprint = binding(config, owner, channel, address)
    key = {"o": owner, "p": "twilio:" + channel}
    ts = now()
    # Email recovery and email verification cannot share a usable challenge.
    if not data.code:
        recent = db(
            """SELECT 1 FROM challenges WHERE owner=:o AND purpose=:p
                  AND expires>:cutoff""",
            **key,
            cutoff=ts + timedelta(minutes=9),
        ).fetchone()
        if recent:
            raise Problem(429, "Wait one minute before requesting a new code.")
        rate = {"o": owner, "p": "sends:" + channel}
        count = db(
            """INSERT INTO challenges VALUES(:o,:p,'',:end,1)
            ON CONFLICT(owner,purpose) DO UPDATE SET
            attempts=CASE WHEN challenges.expires<=:ts THEN 1 ELSE challenges.attempts+1 END,
            expires=CASE WHEN challenges.expires<=:ts THEN :end ELSE challenges.expires END
            RETURNING attempts""",
            **rate,
            end=ts + timedelta(hours=1),
            ts=ts,
        ).fetchone()
        if count["attempts"] > 5:
            raise Problem(429, "Hourly verification limit reached.")
        response = send(config, "Verifications", {"Channel": channel, "To": address})
        sid = response.get("sid", "")
        if (
            response.get("status") != "pending"
            or response.get("channel") != channel
            or not isinstance(sid, str)
            or not re.fullmatch("VE[a-fA-F0-9]{32}", sid)
        ):
            raise Problem(502, "The provider did not start verification.")
        db(
            """INSERT INTO challenges VALUES(:o,:p,:value,:end,5)
            ON CONFLICT(owner,purpose) DO UPDATE SET digest=:value,expires=:end,attempts=5""",
            **key,
            value="|".join((data.purpose, fingerprint, sid)),
            end=ts + timedelta(minutes=10),
        )
        return {"sent": True, "delivery": channel, "expires_in": 600}

    row = db(
        """UPDATE challenges SET attempts=attempts-1
        WHERE owner=:o AND purpose=:p AND expires>:ts AND attempts>0 RETURNING digest""",
        **key,
        ts=ts,
    ).fetchone()
    if not row or not row["digest"].startswith(data.purpose + "|" + fingerprint + "|"):
        return {"verified": False}
    sid = row["digest"].split("|")[-1]
    result = send(config, "VerificationCheck", {"VerificationSid": sid, "Code": data.code})
    if (
        result.get("sid") != sid
        or result.get("status") != "approved"
        or result.get("valid") is not True
    ):
        return {"verified": False}
    db("DELETE FROM challenges WHERE owner=:o AND purpose=:p", **key)
    if data.purpose != "reset":
        db(
            """INSERT INTO challenges VALUES(:o,:p,:value,:end,0)
        ON CONFLICT(owner,purpose) DO UPDATE SET digest=:value,expires=:end""",
            o=owner,
            p="verified:" + data.purpose,
            value=fingerprint,
            end=ts + timedelta(days=90),
        )
    return {"verified": True}
