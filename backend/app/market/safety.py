"""Consent-controlled sharing and fixed-size, metadata-free avatar images."""

import base64
import secrets
import struct
import zlib
from datetime import timedelta
from typing import Literal

from pydantic import Field

from app.market import community, journey
from app.market.accounts import Problem, digest, uid
from app.market.contracts import Input, now


class Photo(Input):
    action: Literal["upload", "delete", "approve", "reject"]
    pixels: str = Field(default="", max_length=65536)
    consent: bool = False
    revision: str | None = Field(default=None, pattern="^[a-f0-9]{32}$")


def encode(pixels):
    # Only RGB pixels cross the boundary. No image parser or file metadata on the server.
    try:
        rgb = base64.b64decode(pixels, validate=True)
        if len(rgb) != 128 * 128 * 3:
            raise ValueError
    except ValueError as exc:
        raise Problem(422, "Choose a valid square thumbnail.") from exc

    def chunk(kind, data):
        return (
            struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))
        )

    lines = b"".join(b"\0" + rgb[i : i + 384] for i in range(0, len(rgb), 384))
    png = (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", 128, 128, 8, 2, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(lines, 9))
        + chunk(b"IEND", b"")
    )
    return "data:image/png;base64," + base64.b64encode(png).decode()


def photo(db, user, data):
    me = user["id"]
    if data.action == "delete":
        db("DELETE FROM member_photos WHERE owner=:me", me=me)
    elif data.action == "upload":
        if not data.consent:
            raise Problem(422, "Consent is required before upload.")
        image = encode(data.pixels)
        db(
            """INSERT INTO member_photos VALUES(:me,:rev,:image,:fp,'pending',:ts)
         ON CONFLICT(owner) DO UPDATE SET revision=:rev,image=:image,fingerprint=:fp,
         state='pending',created=:ts""",
            me=me,
            rev=uid(),
            image=image,
            fp=digest(image),
            ts=now(),
        )
    else:
        community.require_admin(db, user)
        state = "approved" if data.action == "approve" else "rejected"
        row = db(
            """UPDATE member_photos SET state=:state,
         image=CASE WHEN :state='rejected' THEN '' ELSE image END,
         fingerprint=CASE WHEN :state='rejected' THEN '' ELSE fingerprint END
         WHERE revision=:rev AND state='pending' AND owner<>:me RETURNING owner""",
            me=me,
            rev=data.revision,
            state=state,
        ).fetchone()
        if not row:
            raise Problem(409, "Photo no longer available for review.")
        community.notify(db, row["owner"], "Profile photo " + state + ".")
        journey.audit(db, me, "photo_" + state, data.revision)
    return {"saved": True}


class Contact(Input):
    action: Literal["invite", "accept", "remove", "share", "stop"]
    consent: bool = False
    code: str = Field(default="", max_length=32)
    link: str | None = Field(default=None, pattern="^[a-f0-9]{32}$")
    booking: str | None = Field(default=None, pattern="^[a-f0-9]{32}$")


def contact(db, user, data):
    me = user["id"]
    ts = now()
    if data.action in ("invite", "accept", "share") and not data.consent:
        raise Problem(422, "Please confirm consent first.")
    if data.action == "invite":
        db("DELETE FROM trusted_links WHERE owner=:me AND recipient IS NULL", me=me)
        code = secrets.token_hex(8)
        db(
            """INSERT INTO trusted_links(id,owner,token_digest,expires)
           VALUES(:id,:me,:token,:expires)""",
            id=uid(),
            me=me,
            token=digest(code),
            expires=ts + timedelta(minutes=15),
        )
        return {"code": code}
    if data.action == "accept":
        row = db(
            """UPDATE trusted_links SET recipient=:me,accepted=:ts,token_digest=NULL,
         expires=NULL WHERE owner<>:me AND token_digest=:token AND expires>:ts
         AND recipient IS NULL RETURNING owner""",
            me=me,
            ts=ts,
            token=digest(data.code),
        ).fetchone()
        if not row or community.blocked(db, me, row["owner"]):
            raise Problem(409, "Invitation expired or unavailable.")
        community.notify(db, row["owner"], "Emergency contact accepted.")
    elif data.action == "remove":
        row = db(
            """DELETE FROM trusted_links WHERE id=:link AND (owner=:me OR recipient=:me)
          RETURNING id""",
            link=data.link,
            me=me,
        ).fetchone()
        if not row:
            raise Problem(404, "Contact unavailable.")
    else:
        link = db(
            """SELECT recipient FROM trusted_links WHERE id=:link AND owner=:me
         AND recipient IS NOT NULL""",
            link=data.link,
            me=me,
        ).fetchone()
        if not link or community.blocked(db, me, link["recipient"]):
            raise Problem(404, "Contact unavailable.")
        if data.action == "stop":
            db(
                "DELETE FROM shared_trips WHERE link_id=:link AND booking_id=:trip",
                link=data.link,
                trip=data.booking,
            )
        else:
            row = db(
                """INSERT INTO shared_trips SELECT :link,b.id FROM bookings b
              JOIN rides r ON b.ride_id=r.id WHERE b.id=:trip AND b.rider=:me
              AND b.state='confirmed' AND r.arrival>:ts AND NOT r.cancelled
              ON CONFLICT DO NOTHING RETURNING booking_id""",
                link=data.link,
                trip=data.booking,
                me=me,
                ts=ts,
            ).fetchone()
            if not row:
                raise Problem(409, "Trip unavailable or already shared.")
            community.notify(db, link["recipient"], "A trusted traveller shared a trip.")
    return {"saved": True}


def panel(db, user):
    me = user["id"]
    photo = db("SELECT state,image FROM member_photos WHERE owner=:me", me=me).fetchone()
    links = []
    for link in db(
        """SELECT l.*,a.display_name FROM trusted_links l LEFT JOIN accounts a
        ON a.id=CASE WHEN l.owner=:me THEN l.recipient ELSE l.owner END
        WHERE (l.owner=:me OR l.recipient=:me) AND (l.expires IS NULL OR l.expires>:ts)""",
        me=me,
        ts=now(),
    ).fetchall():
        mine = link["owner"] == me
        item = {"id": link["id"], "mine": mine, "name": link["display_name"], "trips": []}
        links.append(item)
        if not link["recipient"] or community.blocked(db, link["owner"], link["recipient"]):
            continue
        for b in db(
            """SELECT b.* FROM shared_trips s JOIN bookings b ON b.id=s.booking_id
          WHERE s.link_id=:link AND b.state='confirmed'""",
            link=link["id"],
        ).fetchall():
            ride = db(
                "SELECT * FROM rides WHERE id=:id AND NOT cancelled", id=b["ride_id"]
            ).fetchone()
            if not ride:
                continue
            stops = journey.legs(db, ride)
            if stops[min(b["last_leg"], len(stops) - 1)][2] <= now():
                continue
            item["trips"].append({"id": b["id"] if mine else None, **journey.segment(db, b, ride)})
    return {"photo": dict(photo) if photo else None, "links": links}
