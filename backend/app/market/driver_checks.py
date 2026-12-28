"""Hosted test onboarding and status-only decisions. Never persist hosted URLs or documents."""

import hmac
import json
from datetime import timedelta
from typing import Literal
from urllib.parse import urlsplit

from pydantic import Field, ValidationError

from app.market import accounts, community, provider_http
from app.market.accounts import Problem, digest, uid
from app.market.contracts import Input, now


class Decision(Input):
    reference: str = Field(pattern="^[0-9a-f]{32}$")
    state: Literal["review", "approved", "declined"]


def scope(settings):
    if settings.app_environment == "production":
        return "manual"
    if settings.identity_mode == "local":
        return "local"
    return digest(
        json.dumps(
            [
                settings.hyperverge_app_id,
                settings.hyperverge_workflow_id,
                settings.hyperverge_account_id,
            ]
        )
    )


def status(db, user):
    key = db.identity_scope
    if key in ("local", "manual"):
        return {"mode": key, "state": "approved" if user["verified"] else "new"}
    row = db(
        "SELECT state,expires,reference FROM driver_checks WHERE owner=:id AND scope=:key",
        id=user["id"],
        key=key,
    ).fetchone()
    result = {"mode": "hyperverge_test", "state": "new"}
    if row:
        result.update(state=row["state"], reference=row["reference"])
        if row["state"] in ("pending", "review"):
            result.update(expires=row["expires"].isoformat())
            if row["expires"] <= now():
                result["state"] = "expired"
    return result


def start(db, user, settings):
    key = scope(settings)
    if key == "local":
        return accounts.verify_demo(db, user, True)
    if key == "manual":
        raise Problem(403, "Driver approval requires a coordinator.")
    if not settings.hyperverge_account_id or settings.hyperverge_account_id != user["id"]:
        raise Problem(403, "Only the configured test driver can start onboarding.")
    secret = settings.hyperverge_app_key
    host = settings.hyperverge_link_host
    if not (
        settings.hyperverge_app_id
        and secret
        and secret.get_secret_value()
        and settings.hyperverge_workflow_id
        and host
    ):
        raise Problem(503, "HyperVerge test setup is incomplete.")
    ref = uid()
    # Reserve before making the request. Concurrent starts cannot replace a valid link.
    if not db(
        """INSERT INTO driver_checks(owner,scope,reference,state,expires)
       VALUES(:owner,:key,:ref,'pending',:expires)
       ON CONFLICT(owner,scope) DO UPDATE SET reference=excluded.reference,
       state='pending',expires=excluded.expires WHERE driver_checks.state='declined'
       OR (driver_checks.state IN ('pending','review') AND driver_checks.expires<=:now)
       RETURNING reference""",
        owner=user["id"],
        key=key,
        ref=ref,
        expires=now() + timedelta(minutes=30),
        now=now(),
    ).fetchone():
        raise Problem(409, "A check already exists. Refresh to see its status.")
    response = provider_http.request(
        "ind.idv.hyperverge.co",
        "/v1/link-kyc/start",
        None,
        None,
        body=json.dumps(
            {"workflowId": settings.hyperverge_workflow_id, "transactionId": ref, "expiry": 30}
        ).encode(),
        extra={"appId": settings.hyperverge_app_id, "appKey": secret.get_secret_value()},
    )
    result = response.get("result")
    url = result.get("startKycUrl") if isinstance(result, dict) else None
    if (
        response.get("status") != "success"
        or not isinstance(url, str)
        or not url.isascii()
        or any(ord(c) <= 32 or ord(c) == 127 for c in url)
        or "\\" in url
        or not url.startswith("https://" + host + "/")
        or not all(c.isalnum() or c in ".-" for c in host)
        or urlsplit(url).hostname != host
    ):
        raise Problem(502, "Invalid HyperVerge test link.")
    return {"url": url, "reference": ref, "state": "pending", "demo": True}


def decide(db, settings, event):
    key = scope(settings)
    if key in ("manual", "local"):
        raise Problem(503, "HyperVerge test review disabled.")
    # One-way transitions make duplicate, stale and out-of-order events harmless.
    row = db(
        """UPDATE driver_checks SET state=:state,
       expires=CASE WHEN :state='review' THEN :deadline ELSE expires END
       WHERE scope=:key AND reference=:ref AND expires>:now
       AND (state='pending' OR (state='review' AND :state!='review')) RETURNING owner""",
        key=key,
        ref=event.reference,
        state=event.state,
        now=now(),
        deadline=now() + timedelta(days=1),
    ).fetchone()
    if row:
        community.notify(db, row["owner"], "Driver identity test status: " + event.state + ".")
    return bool(row)


def relay(db, settings, body, signature):
    secret = settings.hyperverge_webhook_secret
    if not secret or len(secret.get_secret_value()) < 32:
        raise Problem(503, "Identity relay disabled.")
    expected = hmac.digest(secret.get_secret_value().encode(), body, "sha256").hex()
    if not signature.isascii() or not hmac.compare_digest(expected, signature):
        raise Problem(403, "Invalid signature.")
    try:
        event = Decision.model_validate_json(body)
    except ValidationError:
        raise Problem(400, "Invalid decision.") from None
    decide(db, settings, event)
