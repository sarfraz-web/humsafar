"""Passwordless Indian mobile registration, linking and sign-in."""

import re
import secrets
from datetime import timedelta
from typing import Literal

from pydantic import Field, SecretStr

from app.market import accounts, recovery, verification
from app.market.accounts import Problem, digest, uid
from app.market.contracts import Input, now


class Start(Input):
    phone: str = Field(pattern=r"^(?:[+]91)?[0-9]{10}$")
    purpose: Literal["register", "login", "link", "recover"]
    email: str | None = Field(default=None, max_length=254)
    proof: SecretStr | None = Field(default=None, max_length=128)
    support: bool = False


class Confirm(Input):
    ticket: str = Field(pattern="^[a-f0-9]{32}$")
    code: str = Field(pattern="^[0-9]{6}$")
    display_name: str | None = Field(default=None, min_length=1, max_length=60)
    invitation: SecretStr | None = None


def local(config):
    return config.app_environment != "production" and config.verification_mode == "local"


def require_twilio(config):
    if (
        config.verification_mode != "twilio"
        or not config.twilio_api_key_secret
        or not re.fullmatch("SK[a-fA-F0-9]{32}", config.twilio_api_key_sid or "")
        or not re.fullmatch("VA[a-fA-F0-9]{32}", config.twilio_verify_service_sid or "")
    ):
        raise Problem(503, "SMS login is unavailable.")
    if config.app_environment != "production" and not config.verify_sms_to:
        raise Problem(503, "SMS login is unavailable.")


def number(config, data):
    phone = data.phone[-10:]
    if local(config):
        if not phone.startswith("000"):
            raise Problem(422, "Use a test number starting with 000.")
        return "test:" + phone
    require_twilio(config)
    if config.app_environment != "production":
        if phone != "0001234567":
            raise Problem(422, "Use 0001234567 for the test SMS recipient.")
        address = config.verify_sms_to.get_secret_value()
        if not re.fullmatch(r"[+]91[6-9][0-9]{9}", address):
            raise Problem(503, "SMS login is unavailable.")
        phone = address[-10:]
    if not re.fullmatch("[6-9][0-9]{9}", phone):
        raise Problem(422, "Enter a valid Indian mobile number.")
    return "+91" + phone


def start(db, config, data, phone, token):
    ts = now()
    ticket = uid()
    owner = accounts.profile(db, token)["id"] if data.purpose == "link" else ""
    end = ts + timedelta(minutes=5)
    if data.purpose == "recover":
        if config.app_environment != "production" and not (data.email or "").casefold().endswith(
            ("@example.test", "@example.com")
        ):
            raise Problem(422, "Use a synthetic address ending in @example.test.")
        owner, end = recovery.identify(db, data, ts)
    db("DELETE FROM mobile_codes WHERE expires<=:ts", ts=ts)
    row = db(
        """INSERT INTO mobile_codes VALUES(:m,:ticket,:purpose,:owner,'',5,:end,:retry)
      ON CONFLICT(mobile) DO UPDATE SET ticket=:ticket,purpose=:purpose,subject=:owner,
      proof='',remaining=5,expires=:end,resend=:retry WHERE mobile_codes.resend<=:ts
      RETURNING mobile""",
        m=phone,
        ticket=digest(ticket),
        purpose=data.purpose,
        owner=owner,
        ts=ts,
        end=end,
        retry=ts + timedelta(seconds=30),
    ).fetchone()
    if not row:
        raise Problem(429, "Wait 30 seconds before requesting another OTP.")
    result = {"ticket": ticket, "expires_in": int((end - ts).total_seconds())}
    if local(config):
        code = f"{secrets.randbelow(1000000):06d}"
        proof = digest(ticket + code)
        result["test_code"] = code
    else:
        sent = verification.send(config, "Verifications", {"Channel": "sms", "To": phone})
        proof = sent.get("sid")
        if (
            not isinstance(proof, str)
            or not re.fullmatch("VE[a-fA-F0-9]{32}", proof)
            or sent.get("status") != "pending"
            or sent.get("channel") != "sms"
            or sent.get("to") != phone
        ):
            raise Problem(502, "SMS delivery failed.")
    db("UPDATE mobile_codes SET proof=:proof WHERE mobile=:m", proof=proof, m=phone)
    return result


def confirm(db, config, data, token):
    key = digest(data.ticket)
    row = db(
        """UPDATE mobile_codes SET remaining=remaining-1 WHERE ticket=:key
        AND remaining>0 AND expires>:ts RETURNING *""",
        key=key,
        ts=now(),
    ).fetchone()
    if not row:
        return None
    phone = row["mobile"]
    if local(config):
        valid = phone.startswith("test:") and secrets.compare_digest(
            row["proof"], digest(data.ticket + data.code)
        )
    else:
        require_twilio(config)
        if not phone.startswith("+91") or (
            config.app_environment != "production"
            and phone != config.verify_sms_to.get_secret_value()
        ):
            return None
        try:
            checked = verification.send(
                config, "VerificationCheck", {"VerificationSid": row["proof"], "Code": data.code}
            )
        except Problem as exc:
            if exc.status == 429:
                return Problem(429, "SMS checks temporarily limited. Try later.")
            if exc.detail == "Provider record unavailable.":
                db("DELETE FROM mobile_codes WHERE ticket=:key", key=key)
                return None
            return Problem(503, "SMS verification unavailable. Please retry.")
        valid = (
            checked.get("valid") is True
            and checked.get("status") == "approved"
            and checked.get("sid") == row["proof"]
            and checked.get("to") == phone
        )
    if not valid or row["expires"] <= now():
        return None
    db("DELETE FROM mobile_codes WHERE ticket=:key", key=key)
    bound = db("SELECT owner FROM mobile_logins WHERE mobile=:m", m=phone).fetchone()
    if row["purpose"] == "login":
        if not bound:
            return Problem(404, "No account for this number. Create an account first.")
        return accounts.session(db, bound["owner"])
    if bound:
        return Problem(409, "Number already registered. Log in instead.")
    if row["purpose"] == "recover":
        owner = row["subject"]
        recovery.finish(db, owner)
    elif row["purpose"] == "link":
        owner = accounts.profile(db, token)["id"]
        if owner != row["subject"]:
            raise Problem(403, "Account changed. Start again.")
    else:
        if not data.display_name:
            raise Problem(422, "Enter your name.")
        if config.app_environment == "production":
            invite = data.invitation.get_secret_value() if data.invitation else ""
            if not db(
                """DELETE FROM invitations WHERE digest=:key AND expires>:ts
                RETURNING digest""",
                key=digest(invite),
                ts=now(),
            ).fetchone():
                raise Problem(403, "A valid beta invitation is required.")
        owner = uid()
        # Legacy schema requires unique, non-null values. Neither is a login credential.
        db(
            """INSERT INTO accounts(id,email,display_name,password_hash)
           VALUES(:o,:alias,:name,'!')""",
            o=owner,
            alias=owner + "@mobile.invalid",
            name=data.display_name,
        )
    db("INSERT INTO mobile_logins VALUES(:phone,:owner,:ts)", phone=phone, owner=owner, ts=now())
    return accounts.session(db, owner)
