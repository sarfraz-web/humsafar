"""Member controls. Session credentials and unlisted bios stay private."""

from datetime import timedelta
from typing import Literal

from pydantic import Field

from app.market import community, journey
from app.market.accounts import Problem, digest, uid
from app.market.contracts import City, Input, city, now


class Save(Input):
    action: Literal["watch", "unwatch", "favourite", "remove", "revoke", "invite"]
    origin: City | None = None
    destination: City | None = None
    target: str | None = Field(default=None, pattern="^[a-f0-9]{32}$")


class Restrict(Input):
    action: Literal["suspend", "ban", "restore"]
    target: str = Field(pattern="^[a-f0-9]{32}$")


def library(db, user, token):
    me = user["id"]
    current = digest(token)
    sessions = [
        {
            "key": digest(row["digest"])[:32],
            "current": row["digest"] == current,
            "expires": row["expires"],
        }
        for row in db(
            """SELECT digest,expires FROM sessions
                WHERE account_id=:me AND expires>:ts ORDER BY expires DESC""",
            me=me,
            ts=now(),
        )
    ]
    routes = db("SELECT origin,destination FROM watches WHERE owner=:me", me=me)
    saved = db(
        """SELECT r.origin,r.destination,r.id,r.departure FROM favourites f
     JOIN rides r ON r.id=f.ride_id WHERE f.owner=:me AND NOT cancelled AND departure>:ts
     ORDER BY departure""",
        me=me,
        ts=now(),
    )

    def named(row):
        return {
            **dict(row),
            "origin_name": city(row["origin"], db)["name"],
            "destination_name": city(row["destination"], db)["name"],
        }

    return {
        "referral": next(
            (item["code"] for item in db("SELECT code FROM referral_codes WHERE owner=:me", me=me)),
            None,
        ),
        "sessions": sessions,
        "routes": [named(r) for r in routes],
        "rides": [named(r) for r in saved],
    }


def save(db, user, data, token):
    me = user["id"]
    if data.action == "invite":
        db(
            "INSERT INTO referral_codes VALUES(:me,:code) ON CONFLICT(owner) DO NOTHING",
            me=me,
            code=uid()[:12].upper(),
        )
    elif data.action in ("watch", "unwatch"):
        if data.origin and data.destination:
            city(data.origin, db)
            city(data.destination, db)
        if not data.origin or not data.destination or data.origin == data.destination:
            raise Problem(422, "Choose two different cities.")
        sql = (
            "INSERT INTO watches VALUES(:me,:a,:b) ON CONFLICT DO NOTHING"
            if data.action == "watch"
            else "DELETE FROM watches WHERE owner=:me AND origin=:a AND destination=:b"
        )
        db(sql, me=me, a=data.origin, b=data.destination)
    elif data.action == "revoke":
        for item in db("SELECT digest FROM sessions WHERE account_id=:me", me=me).fetchall():
            if digest(item["digest"])[:32] == data.target and item["digest"] != digest(token):
                db(
                    "DELETE FROM sessions WHERE account_id=:me AND digest=:key",
                    me=me,
                    key=item["digest"],
                )
                journey.audit(db, me, "revoke", me)
                return {"saved": True}
        raise Problem(404, "Session unavailable.")
    elif data.action == "remove":
        db("DELETE FROM favourites WHERE owner=:me AND ride_id=:ride", me=me, ride=data.target)
    else:
        if not db(
            """SELECT 1 FROM rides WHERE id=:ride AND departure>:ts AND NOT cancelled""",
            ride=data.target,
            ts=now(),
        ).fetchone():
            raise Problem(404, "Ride unavailable.")
        db(
            "INSERT INTO favourites VALUES(:me,:ride) ON CONFLICT DO NOTHING",
            me=me,
            ride=data.target,
        )
    return {"saved": True}


def public(db, driver):
    profile = db(
        "SELECT avatar,bio FROM profiles WHERE owner=:id AND discoverable", id=driver
    ).fetchone()
    photo = (
        db(
            """SELECT image FROM member_photos WHERE owner=:id AND state='approved'""", id=driver
        ).fetchone()
        if profile
        else None
    )
    count = db(
        """SELECT COUNT(*) AS n FROM rides WHERE driver_id=:id AND phase='completed'
              AND NOT cancelled""",
        id=driver,
    ).fetchone()
    reviews = db(
        """SELECT score,comment FROM reviews WHERE subject=:id AND comment<>''
                ORDER BY booking_id LIMIT 10""",
        id=driver,
    )
    return {
        "photo": photo["image"] if photo else None,
        "completed": count["n"],
        "bio": profile["bio"] if profile else "",
        "avatar": profile["avatar"] if profile else None,
        "reviews": [dict(r) for r in reviews],
    }


def moderate(db, user, data):
    community.require_admin(db, user)
    actor = user["id"]
    target = data.target
    if (
        actor == target
        or db("SELECT 1 FROM moderators WHERE owner=:target", target=target).fetchone()
    ):
        raise Problem(403, "Cannot restrict a moderator.")
    if not db("SELECT 1 FROM accounts WHERE id=:id", id=target).fetchone():
        raise Problem(404, "Account unavailable.")
    if data.action == "restore":
        db("DELETE FROM restrictions WHERE owner=:id", id=target)
    else:
        if db(
            """SELECT 1 FROM bookings b JOIN rides r ON r.id=b.ride_id
         WHERE (b.rider=:id OR r.driver_id=:id) AND r.phase<>'completed'
         AND (b.state='confirmed' OR (b.state='held' AND b.expires>:ts))""",
            id=target,
            ts=now(),
        ).fetchone():
            raise Problem(409, "Resolve active travel commitments before restriction.")
        db(
            """INSERT INTO restrictions VALUES(:id,:action,:expires)
            ON CONFLICT(owner) DO UPDATE SET kind=excluded.kind,expires=excluded.expires""",
            id=target,
            action=data.action,
            expires=now() + timedelta(days=1) if data.action == "suspend" else None,
        )
        db("DELETE FROM sessions WHERE account_id=:id", id=target)
        db(
            """UPDATE rides SET cancelled=true WHERE driver_id=:id AND departure>:ts""",
            id=target,
            ts=now(),
        )
    journey.audit(db, actor, data.action, target)
    return {"saved": True}


class PairDecision(Input):
    first: str = Field(pattern="^[a-f0-9]{32}$")
    second: str = Field(pattern="^[a-f0-9]{32}$")
    decision: Literal["dismiss", "escalate", "clear"]


PAIRS = """WITH signals AS (
 SELECT DISTINCT x.owner AS a,y.owner AS b,'name_vehicle' AS signal
 FROM vehicles x JOIN vehicles y ON lower(x.model)=lower(y.model)
 AND lower(x.color)=lower(y.color) AND x.owner<y.owner
 JOIN accounts i ON x.owner=i.id JOIN accounts j ON y.owner=j.id
 WHERE lower(trim(i.display_name))=lower(trim(j.display_name))
 UNION ALL
 SELECT x.owner,y.owner,'same_photo' FROM member_photos x
 JOIN member_photos y ON x.fingerprint=y.fingerprint AND x.owner<y.owner
 WHERE x.state='approved' AND y.state='approved'
), matches AS (
 SELECT a,b,CASE WHEN COUNT(*)>1 THEN 'photo_and_vehicle' ELSE MIN(signal) END AS evidence
 FROM signals GROUP BY a,b
), queue AS (
 SELECT a,b,evidence FROM matches
 UNION SELECT first_id,second_id,evidence FROM account_reviews WHERE decision='escalate'
)
SELECT DISTINCT a.id AS first_id,b.id AS second_id,a.display_name,
 CASE WHEN r.evidence=q.evidence THEN r.decision END AS decision,q.evidence
 FROM queue q JOIN accounts a ON a.id=q.a JOIN accounts b ON b.id=q.b
 LEFT JOIN account_reviews r ON r.first_id=q.a AND r.second_id=q.b
 WHERE a.id<>:actor AND b.id<>:actor AND (r.decision IS NULL OR
 (r.decision='escalate' AND q.evidence=r.evidence) OR
 (r.decision<>'escalate' AND q.evidence<>r.evidence))"""


def review_pair(db, user, data):
    community.require_admin(db, user)
    params = {"actor": user["id"], "a": data.first, "b": data.second}
    match = db(PAIRS + " AND a.id=:a AND b.id=:b", **params).fetchone()
    if not match:
        raise Problem(404, "Match unavailable.")
    if data.decision == "clear":
        changed = db(
            """UPDATE account_reviews SET decision='clear',reviewed_by=:actor,created=:ts
            WHERE first_id=:a AND second_id=:b AND decision='escalate' AND actor<>:actor
            AND first_id<>:actor AND second_id<>:actor RETURNING first_id""",
            ts=now(),
            **params,
        )
    else:
        changed = db(
            """INSERT INTO account_reviews(first_id,second_id,actor,decision,created,evidence)
         VALUES(:a,:b,:actor,:decision,:ts,:evidence)
         ON CONFLICT(first_id,second_id) DO UPDATE SET actor=:actor,decision=:decision,
         created=:ts,evidence=:evidence,reviewed_by=NULL WHERE account_reviews.decision<>'escalate'
         AND account_reviews.evidence<>:evidence RETURNING first_id""",
            ts=now(),
            decision=data.decision,
            evidence=match["evidence"],
            **params,
        )
    if not changed.fetchone():
        raise Problem(409, "Case already reviewed or requires a different moderator.")
    journey.audit(db, user["id"], "pair_" + data.decision, data.first + "-" + data.second)
    return {"saved": True}


def operations(db, user):
    community.require_admin(db, user)
    metrics = db("""SELECT COUNT(*) AS confirmed, COALESCE(SUM(b.amount),0) AS gross,
        COALESCE(SUM(CASE WHEN s.booking_id IS NOT NULL
        THEN (b.amount+b.discount)*r.commission_bps/10000 ELSE 0 END),0) AS earned
        FROM bookings b JOIN rides r ON b.ride_id=r.id
        LEFT JOIN settlements s ON s.booking_id=b.id WHERE b.state='confirmed'""").fetchone()
    queue = db("""SELECT DISTINCT b.id,b.amount,b.state FROM bookings b JOIN captures c
        ON c.booking_id=b.id WHERE c.review OR b.state='refund_pending' LIMIT 100""")
    checks = db(
        """SELECT owner,state,expires FROM driver_checks
        WHERE scope=:scope AND state IN ('pending','review') AND expires>:ts
        ORDER BY expires LIMIT 100""",
        scope=getattr(db, "identity_scope", "local"),
        ts=now(),
    )
    flags = db(
        """SELECT b.id, b.rider, b.boarding, r.departure
           FROM bookings b JOIN rides r ON b.ride_id=r.id
           WHERE b.state='confirmed' AND (b.boarding='no_show' OR
             (r.phase<>'completed' AND EXISTS (
                SELECT 1 FROM bookings other JOIN rides alt ON alt.id=other.ride_id
                WHERE other.rider=b.rider AND other.id<>b.id AND other.state='confirmed'
                 AND alt.phase<>'completed' AND alt.departure<r.arrival
                 AND alt.arrival>r.departure)))
           ORDER BY r.departure DESC LIMIT 100"""
    )
    people = db(
        """SELECT a.id,a.display_name,x.kind,COUNT(p.id) AS reports
        FROM accounts a LEFT JOIN restrictions x ON x.owner=a.id
        AND (x.expires IS NULL OR x.expires>:ts)
        LEFT JOIN reports p ON p.subject=a.id AND NOT p.resolved
        WHERE NOT EXISTS(SELECT 1 FROM moderators WHERE owner=a.id) AND a.id<>'demo'
        GROUP BY a.id,a.display_name,x.kind ORDER BY COUNT(p.id) DESC,a.display_name LIMIT 100""",
        ts=now(),
    )
    cases = db("""SELECT booking_id,created,resolved,reason FROM reports
        ORDER BY created DESC LIMIT 100""")
    events = db(
        """SELECT actor,action,subject,created FROM activity ORDER BY created DESC LIMIT 100"""
    )
    return {
        "photos": [
            dict(p)
            for p in db(
                """SELECT revision,image FROM member_photos
        WHERE state='pending' AND owner<>:me ORDER BY created LIMIT 12""",
                me=user["id"],
            )
        ],
        "metrics": dict(metrics),
        "checks": [dict(r) for r in checks],
        "flags": [dict(r) for r in flags],
        "currency": "INR",
        "pairs": [dict(r) for r in db(PAIRS + " LIMIT 100", actor=user["id"])],
        "review": [dict(r) for r in queue],
        "people": [dict(r) for r in people],
        "cases": [dict(r) for r in cases],
        "events": [dict(r) for r in events],
    }
