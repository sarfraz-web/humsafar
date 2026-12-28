from datetime import timedelta
from typing import Literal

from pydantic import Field

from app.market.accounts import Problem, digest, uid
from app.market.contracts import Input, now


class Interaction(Input):
    action: Literal["seen", "typing", "message", "rate", "report", "appeal", "block", "unblock"]
    text: str = Field(default="", max_length=500)
    score: int | None = Field(default=None, ge=1, le=5, strict=True)


def notify(db, owner, body):
    db(
        "INSERT INTO notices(id,owner,body,created) VALUES(:id,:owner,:body,:created)",
        id=uid(),
        owner=owner,
        body=body,
        created=now(),
    )


def blocked(db, a, b):
    return bool(
        db(
            """SELECT 1 FROM blocks WHERE (owner=:a AND subject=:b)
                      OR (owner=:b AND subject=:a)""",
            a=a,
            b=b,
        ).fetchone()
    )


PARTIES = """SELECT b.id,b.rider,b.state,b.amount,b.seats,r.driver_id,
    COALESCE(first_stop.city,r.origin) AS origin,
    COALESCE(last_stop.city,r.destination) AS destination,
    r.phase,b.boarding,
    COALESCE(first_stop.arrival,r.departure) AS departure,
    COALESCE(last_stop.arrival,r.arrival) AS arrival,
    COALESCE(first_stop.point,r.pickup) AS pickup,
    COALESCE(last_stop.point,r.dropoff) AS dropoff,
    (SELECT CASE WHEN resolved THEN 'resolved' ELSE 'open' END FROM reports
     WHERE booking_id=b.id AND author=:me) AS report_status,
    (SELECT resolved AND appeal IS NULL FROM reports WHERE booking_id=b.id AND author=:me)
       AS appealable,
    (SELECT decision FROM reports WHERE booking_id=b.id AND author=:me) AS decision,
    driver.display_name AS driver,passenger.display_name AS passenger
    FROM bookings b JOIN rides r ON b.ride_id=r.id
    JOIN accounts driver ON r.driver_id=driver.id JOIN accounts passenger ON b.rider=passenger.id
    LEFT JOIN waypoints first_stop ON first_stop.ride_id=r.id AND first_stop.position=b.first_leg-1
    LEFT JOIN waypoints last_stop ON last_stop.ride_id=r.id AND last_stop.position=b.last_leg-1
    WHERE (b.rider=:me OR r.driver_id=:me)
    AND b.state IN ('confirmed','refund_pending','refunded')"""


def other(row, me):
    return row["driver_id"] if row["rider"] == me else row["rider"]


def revision(db, me):
    latest = db(
        """SELECT id,seen FROM notices WHERE owner=:me
               ORDER BY created DESC,id DESC LIMIT 1""",
        me=me,
    ).fetchone()
    signals = db(
        """SELECT rd.booking_id,rd.seen,rd.typing_until FROM reading rd
        JOIN bookings b ON b.id=rd.booking_id JOIN rides r ON r.id=b.ride_id
        WHERE (r.driver_id=:me OR b.rider=:me) AND rd.owner<>:me ORDER BY rd.booking_id""",
        me=me,
    )
    marker = str(
        [
            (s["booking_id"], str(s["seen"]), bool(s["typing_until"] and s["typing_until"] > now()))
            for s in signals
        ]
    )
    return digest(me + marker + ":" + (latest["id"] + str(bool(latest["seen"])) if latest else ""))


def inbox(db, user):
    me = user["id"]
    notices = db(
        """SELECT body,created,seen FROM notices WHERE owner=:me
                  ORDER BY created DESC LIMIT 30""",
        me=me,
    ).fetchall()
    threads = []
    for row in db(PARTIES + " ORDER BY r.departure DESC", me=me).fetchall():
        peer = other(row, me)
        read = db(
            "SELECT seen,typing_until FROM reading WHERE owner=:peer AND booking_id=:id",
            peer=peer,
            id=row["id"],
        ).fetchone()
        messages = db(
            """SELECT author,body,created FROM messages WHERE booking_id=:id
                       ORDER BY created DESC LIMIT 50""",
            id=row["id"],
        ).fetchall()
        threads.append(
            {
                "id": row["id"],
                "typing": bool(read and read["typing_until"] and read["typing_until"] > now()),
                "peer": row["driver"] if me == row["rider"] else row["passenger"],
                "route": row["origin"] + " to " + row["destination"],
                "departure": row["departure"],
                "arrival": row["arrival"],
                "pickup": row["pickup"],
                "dropoff": row["dropoff"],
                "report_status": row["report_status"],
                "appealable": bool(row["appealable"]),
                "decision": row["decision"],
                "amount": row["amount"],
                "seats": row["seats"],
                "state": row["state"],
                "complete": row["phase"] == "completed" and row["boarding"] == "aboard",
                "driving": me == row["driver_id"],
                "blocked": blocked(db, me, peer),
                "mine": bool(
                    db(
                        "SELECT 1 FROM blocks WHERE owner=:o AND subject=:s", o=me, s=peer
                    ).fetchone()
                ),
                "rated": bool(
                    db(
                        "SELECT 1 FROM reviews WHERE booking_id=:id AND author=:me",
                        id=row["id"],
                        me=me,
                    ).fetchone()
                ),
                "messages": [
                    {
                        "text": m["body"],
                        "mine": m["author"] == me,
                        "created": m["created"],
                        "seen": bool(read and read["seen"] and m["created"] <= read["seen"]),
                    }
                    for m in reversed(messages)
                ],
            }
        )
    unread = db(
        "SELECT COUNT(*) AS total FROM notices WHERE owner=:me AND NOT seen", me=me
    ).fetchone()["total"]
    return {
        "unread": unread,
        "revision": revision(db, me),
        "notices": [dict(n) for n in notices],
        "threads": threads,
    }


def mark_read(db, user):
    db("UPDATE notices SET seen=true WHERE owner=:owner", owner=user["id"])
    return {"read": True}


def interact(db, user, booking_id, data):
    me = user["id"]
    row = db(PARTIES + " AND b.id=:id", me=me, id=booking_id).fetchone()
    if not row:
        raise Problem(404, "Trip not found.")
    peer = other(row, me)
    if data.action in ("typing", "seen"):
        if blocked(db, me, peer) or row["state"] != "confirmed":
            raise Problem(403, "Conversation unavailable.")
        column = "seen" if data.action == "seen" else "typing_until"
        timestamp = now() if column == "seen" else now() + timedelta(seconds=5)
        db(
            f"""INSERT INTO reading(owner,booking_id,{column}) VALUES(:me,:id,:ts)
           ON CONFLICT(owner,booking_id) DO UPDATE SET {column}=:ts""",
            me=me,
            id=booking_id,
            ts=timestamp,
        )
        return {"saved": True}
    if data.action in ("block", "unblock"):
        if data.action == "block":
            db("INSERT INTO blocks VALUES(:me,:peer) ON CONFLICT DO NOTHING", me=me, peer=peer)
        else:
            db("DELETE FROM blocks WHERE owner=:me AND subject=:peer", me=me, peer=peer)
        return {"saved": True}
    if data.action == "rate":
        if (
            row["state"] != "confirmed"
            or row["phase"] != "completed"
            or row["boarding"] != "aboard"
            or not data.score
        ):
            raise Problem(409, "Rate only completed journeys.")
        db(
            "INSERT INTO reviews VALUES(:id,:me,:peer,:score,:comment)",
            comment=data.text,
            id=booking_id,
            me=me,
            peer=peer,
            score=data.score,
        )
        notify(db, peer, "A traveller rated your journey.")
    elif not data.text:
        raise Problem(422, "Enter a message.")
    elif data.action == "appeal":
        report = db(
            """UPDATE reports SET appeal=:reason,resolved=false,escalated=true
           WHERE booking_id=:booking AND author=:me AND resolved AND appeal IS NULL
           RETURNING id""",
            booking=booking_id,
            me=me,
            reason=data.text,
        ).fetchone()
        if not report:
            raise Problem(409, "Appeal unavailable.")
        from app.market.journey import audit

        audit(db, me, "appeal", report["id"])
    elif data.action == "report":
        db(
            """INSERT INTO reports(id,booking_id,author,subject,reason,created)
            VALUES(:id,:booking,:me,:peer,:reason,:ts)""",
            id=uid(),
            booking=booking_id,
            me=me,
            peer=peer,
            reason=data.text,
            ts=now(),
        )
    else:
        if row["state"] != "confirmed" or blocked(db, me, peer):
            raise Problem(403, "Messaging unavailable.")
        db(
            "INSERT INTO messages VALUES(:id,:booking,:me,:body,:ts)",
            id=uid(),
            booking=booking_id,
            me=me,
            body=data.text,
            ts=now(),
        )
        db(
            "UPDATE reading SET typing_until=NULL WHERE booking_id=:id AND owner=:me",
            id=booking_id,
            me=me,
        )
        notify(db, peer, "New message from " + user["display_name"])
    return {"saved": True}


def require_admin(db, user):
    if not db("SELECT 1 FROM moderators WHERE owner=:me", me=user["id"]).fetchone():
        raise Problem(403, "Moderator access required.")


CLEAR = """NOT EXISTS(SELECT 1 FROM reports p WHERE p.booking_id=b.id AND NOT p.resolved)
           AND NOT EXISTS(SELECT 1 FROM captures c WHERE c.booking_id=b.id AND c.review)
           AND EXISTS(SELECT 1 FROM captures c WHERE c.booking_id=b.id AND NOT c.review)"""


def payouts(db, user):
    rows = db(
        f"""SELECT b.id,
        (b.amount+b.discount)-((b.amount+b.discount)*r.commission_bps/10000) AS amount,
    b.currency,r.origin,r.destination,r.arrival,
    s.created AS recorded,
    CASE WHEN s.created IS NOT NULL THEN 'recorded'
         WHEN NOT ({CLEAR}) THEN 'review'
         WHEN b.boarding='no_show' THEN 'review'
         WHEN r.phase!='completed' THEN 'upcoming' ELSE 'ready' END AS status
    FROM bookings b JOIN rides r ON r.id=b.ride_id
    LEFT JOIN settlements s ON s.booking_id=b.id
    WHERE r.driver_id=:owner AND b.state='confirmed'
    ORDER BY r.arrival DESC,b.id LIMIT 100""",
        owner=user["id"],
        ts=now(),
    )
    return {"items": [dict(r) for r in rows]}


def admin(db, user):
    require_admin(db, user)
    counts = {
        table: db(f"SELECT COUNT(*) AS n FROM {table}").fetchone()["n"]
        for table in ("accounts", "rides", "bookings")
    }
    reports = db("""SELECT p.id,p.booking_id,p.reason,p.created,p.appeal,p.escalated,
                  b.boarding,p.decision FROM reports p JOIN bookings b ON b.id=p.booking_id
                  WHERE NOT p.resolved ORDER BY p.escalated DESC,p.created LIMIT 100""")
    pending = db(
        f"""SELECT b.id,
        (b.amount+b.discount)-((b.amount+b.discount)*r.commission_bps/10000) AS amount
        FROM bookings b JOIN rides r ON r.id=b.ride_id
        WHERE b.state='confirmed' AND r.phase='completed' AND b.boarding='aboard'
        AND NOT EXISTS(SELECT 1 FROM settlements s WHERE s.booking_id=b.id)
        AND {CLEAR}
        ORDER BY r.arrival LIMIT 100""",
        ts=now(),
    )
    return {
        "counts": counts,
        "reports": [dict(r) for r in reports],
        "pending": [dict(r) for r in pending],
    }


def moderate(db, user, action, resource, demo):
    require_admin(db, user)
    if action in ("resolve", "escalate", "uphold", "correct"):
        report = db(
            """UPDATE reports SET resolved=resolved WHERE id=:id AND NOT resolved
           AND author<>:me AND subject<>:me RETURNING *""",
            id=resource,
            me=user["id"],
        ).fetchone()
        if not report:
            raise Problem(404, "Report unavailable.")
        if report["escalated"] and (action == "escalate" or report["reviewer"] == user["id"]):
            raise Problem(409, "An independent moderator must review this case.")
        if action == "escalate":
            db(
                "UPDATE reports SET escalated=true,reviewer=:me WHERE id=:id",
                me=user["id"],
                id=resource,
            )
            notify(db, report["author"], "Your case was escalated for independent review.")
            return {"saved": True}
        booking = db(
            """UPDATE bookings SET boarding=boarding WHERE id=:id RETURNING boarding""",
            id=report["booking_id"],
        ).fetchone()
        missed = booking["boarding"] == "no_show"
        if missed != (action in ("correct", "uphold")):
            raise Problem(409, "Review the current attendance before deciding.")
        if action == "correct":
            db("UPDATE bookings SET boarding='aboard' WHERE id=:id", id=report["booking_id"])
            notify(db, report["subject"], "Pickup attendance corrected after review.")
        row = db(
            """UPDATE reports SET resolved=true,reviewer=:me,decision=:decision
               WHERE id=:id AND NOT resolved RETURNING author""",
            id=resource,
            me=user["id"],
            decision=action,
        ).fetchone()
        if not row:
            raise Problem(404, "Report unavailable.")
        notify(db, row["author"], "Your report has been reviewed.")
    else:
        if not demo:
            raise Problem(503, "Live payouts are disabled.")
        row = db(
            f"""INSERT INTO settlements(booking_id,created)
            SELECT b.id,:ts FROM bookings b JOIN rides r ON r.id=b.ride_id
            WHERE b.id=:id AND b.state='confirmed' AND r.phase='completed' AND b.boarding='aboard'
            AND {CLEAR}
            ON CONFLICT DO NOTHING RETURNING booking_id""",
            id=resource,
            ts=now(),
        ).fetchone()
        if not row:
            raise Problem(409, "Settlement unavailable.")
        driver = db(
            """SELECT r.driver_id FROM rides r JOIN bookings b ON b.ride_id=r.id
                     WHERE b.id=:id""",
            id=resource,
        ).fetchone()
        notify(db, driver["driver_id"], "Demo payout recorded. No funds moved.")
    return {"saved": True}
