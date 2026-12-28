"""Bodyless Web Push. A subscription belongs to a single revocable login."""

import asyncio
import base64
import json
import logging
import re
import time
from datetime import timedelta
from http.client import HTTPException, HTTPSConnection
from pathlib import Path
from typing import Literal
from urllib.parse import urlsplit

from pydantic import Field
from sqlalchemy import text

from app.market.accounts import Problem
from app.market.contracts import Input, now


class Device(Input):
    action: Literal["status", "subscribe", "unsubscribe"]
    endpoint: str = Field(default="", max_length=2048)


def allowed(endpoint):
    return re.fullmatch(
        r"https://(?:fcm\.googleapis\.com/(?:fcm/send|wp/[a-zA-Z0-9_-]+)|"
        r"updates\.push\.services\.mozilla\.com/wpush/v[12]|web\.push\.apple\.com)"
        r"/[A-Za-z0-9_.:=-]{8,}",
        endpoint,
    )


def b64(value):
    return base64.urlsafe_b64encode(value).decode().rstrip("=")


class Sender:
    def __init__(self, path, subject):
        from cryptography.hazmat.primitives import serialization as fmt
        from cryptography.hazmat.primitives.asymmetric import ec

        if not re.fullmatch(r"mailto:[^@\s]+@[^@\s]+", subject):
            raise ValueError("Invalid push subject")
        self.subject = subject
        if not path.exists():
            key = ec.generate_private_key(ec.SECP256R1())
            with path.open("xb") as stream:
                stream.write(
                    key.private_bytes(fmt.Encoding.PEM, fmt.PrivateFormat.PKCS8, fmt.NoEncryption())
                )
            path.chmod(0o600)
        self.key = fmt.load_pem_private_key(path.read_bytes(), password=None)
        if (
            not isinstance(self.key, ec.EllipticCurvePrivateKey)
            or self.key.curve.name != "secp256r1"
        ):
            raise ValueError("Invalid push key")
        self.public = b64(
            self.key.public_key().public_bytes(
                fmt.Encoding.X962, fmt.PublicFormat.UncompressedPoint
            )
        )

    def send(self, endpoint):
        from cryptography.hazmat.primitives import hashes
        from cryptography.hazmat.primitives.asymmetric import ec, utils

        if not allowed(endpoint):
            return 410
        target = urlsplit(endpoint)
        claims = {
            "aud": "https://" + target.hostname,
            "exp": int(time.time()) + 3600,
            "sub": self.subject,
        }
        token = b64(b'{"typ":"JWT","alg":"ES256"}') + "." + b64(json.dumps(claims).encode())
        signature = self.key.sign(token.encode(), ec.ECDSA(hashes.SHA256()))
        a, b = utils.decode_dss_signature(signature)
        jwt = token + "." + b64(a.to_bytes(32, "big") + b.to_bytes(32, "big"))
        conn = HTTPSConnection(target.hostname, timeout=4)
        try:
            conn.request(
                "POST",
                target.path,
                b"",
                {
                    "TTL": "300",
                    "Topic": "humsafar",
                    "Authorization": f"vapid t={jwt}, k={self.public}",
                },
            )
            return conn.getresponse().status
        except (HTTPException, OSError):
            return 503
        finally:
            conn.close()


def configured(settings):
    if settings.app_environment == "test":
        return None
    path = settings.push_key_file
    if not path and settings.app_environment == "development":
        path = Path(__file__).resolve().parents[2] / ".dev" / "push.pem"
        path.parent.mkdir(exist_ok=True)
    if not path:
        return None
    try:
        return Sender(Path(path), settings.push_subject)
    except (ImportError, OSError, ValueError):
        logging.getLogger(__name__).warning("Browser push unavailable. Check key and dependencies.")
        return None


def register(db, session, sender, data):
    if data.action == "unsubscribe":
        db("DELETE FROM push_devices WHERE session_id=:s", s=session)
    if data.action == "subscribe":
        if not sender:
            raise Problem(503, "Browser push unavailable.")
        if not allowed(data.endpoint):
            raise Problem(422, "Unsupported notification service.")
        db(
            """INSERT INTO push_devices(session_id,endpoint,cursor_time,retry_at)
        VALUES(:s,:url,:ts,:ts) ON CONFLICT(session_id) DO UPDATE SET endpoint=:url,
        cursor_time=:ts,retry_at=:ts,failures=0""",
            s=session,
            url=data.endpoint,
            ts=now(),
        )
    row = db("SELECT endpoint FROM push_devices WHERE session_id=:s", s=session).fetchone()
    return {
        "active": bool(row and row["endpoint"] == data.endpoint),
        "key": sender.public if sender else None,
    }


def deliver(engine, sender):
    ts = now()
    with engine.begin() as conn:
        item = (
            conn.execute(
                text("""UPDATE push_devices SET retry_at=:lease
        WHERE session_id=(SELECT d.session_id FROM push_devices d JOIN sessions s
         ON s.digest=d.session_id WHERE s.expires>:ts AND d.retry_at<=:ts AND EXISTS(
          SELECT 1 FROM notices n WHERE n.owner=s.account_id AND NOT n.seen
          AND n.created>d.cursor_time AND n.created<=:ts)
          ORDER BY d.retry_at LIMIT 1) AND retry_at<=:ts
        RETURNING session_id,endpoint,failures"""),
                {"ts": ts, "lease": ts + timedelta(seconds=45)},
            )
            .mappings()
            .first()
        )
    if not item:
        return False
    status = sender.send(item["endpoint"])
    match = " WHERE session_id=:session_id AND endpoint=:endpoint"
    with engine.begin() as conn:
        if status in (404, 410):
            conn.execute(text("DELETE FROM push_devices" + match), dict(item))
        elif 200 <= status < 300:
            conn.execute(
                text("UPDATE push_devices SET cursor_time=:ts,failures=0" + match),
                {**item, "ts": ts},
            )
        else:
            retry = ts + timedelta(seconds=min(3600, 30 * 2 ** min(item["failures"], 7)))
            conn.execute(
                text("UPDATE push_devices SET failures=failures+1,retry_at=:at" + match),
                {**item, "at": retry},
            )
    return True


async def worker(engine, sender):
    while True:
        try:
            worked = await asyncio.to_thread(deliver, engine, sender)
            await asyncio.sleep(0.2 if worked else 8)
        except Exception:
            logging.getLogger(__name__).warning("Notification delivery paused, retrying.")
            await asyncio.sleep(30)
