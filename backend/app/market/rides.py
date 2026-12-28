from datetime import UTC, datetime, time, timedelta

from app.market import journey, members
from app.market.accounts import VERIFIED, Problem, digest, uid
from app.market.community import blocked
from app.market.contracts import IST, city, now

# The local browser harness used UUID mailboxes on the reserved example.test domain.
PUBLIC = """(:fixtures OR (r.driver_id<>'demo' AND NOT EXISTS(
    SELECT 1 FROM accounts test_driver WHERE test_driver.id=r.driver_id
    AND test_driver.display_name='Example Driver'
    AND test_driver.email LIKE '________-____-____-____-____________@example.test'
)))"""
ACTIVE = "(state='confirmed' OR (state='held' AND expires>:now))"
# A seat used on any leg cannot be sold for the entire journey.
AVAILABLE = (
    "r.capacity - "
    + " - ".join(
        f"CASE WHEN EXISTS(SELECT 1 FROM bookings WHERE ride_id=r.id AND {ACTIVE} "
        f"AND seat_numbers LIKE '%{n}%') THEN 1 ELSE 0 END"
        for n in range(1, 5)
    )
    + f" - COALESCE((SELECT SUM(seats) FROM bookings WHERE ride_id=r.id "
    f"AND {ACTIVE} AND seat_numbers=''),0)"
)
SELECT = f"""
SELECT r.*,a.display_name,{VERIFIED},
 (SELECT AVG(score) FROM reviews WHERE subject=r.driver_id) AS stars,
 (SELECT COUNT(*) FROM reviews WHERE subject=r.driver_id) AS ratings,
 {AVAILABLE} AS available
FROM rides r JOIN accounts a ON a.id=r.driver_id
"""


def summary(row, db):
    def stop(place, point, timestamp):
        return {
            "city": city(row[place], db),
            "meeting_point": row[point],
            "timestamp": row[timestamp].astimezone(IST).isoformat(),
        }

    return {
        "id": row["id"],
        "phase": row["phase"],
        "approval": bool(row["approval"]),
        "verified_only": bool(row["verified_only"]),
        "preferences": row["preferences"],
        "fee_bps": row["fee_bps"],
        "origin": stop("origin", "pickup", "departure"),
        "destination": stop("destination", "dropoff", "arrival"),
        "driver": {
            "display_name": row["display_name"],
            "identity_verified": bool(row["verified"]),
            "rating": round(float(row["stars"]), 1) if row["stars"] else None,
            "review_count": row["ratings"],
        },
        "vehicle": {"model": row["model"], "color": row["color"]},
        "price_per_seat": {"amount_minor": row["price"], "currency": row["currency"]},
        "available_seats": int(row["available"]),
        "total_seats": row["capacity"],
        "luggage": row["luggage"],
        "note": row["note"],
        "cancelled": bool(row["cancelled"]),
    }


def lookup(db, ride_id, private=False):
    row = db(
        SELECT + " WHERE r.id=:id AND " + PUBLIC,
        fixtures=private or getattr(db, "fixtures", True),
        id=ride_id,
        identity_scope=getattr(db, "identity_scope", "local"),
        now=now(),
    ).fetchone()
    if not row or (not private and (row["cancelled"] or row["departure"] <= now())):
        raise Problem(404, "Ride unavailable.")
    return row


def publish(db, user, data, settings=None):
    for stop in (data.origin, *data.via, data.destination):
        city(stop.city_id, db)
    if data.origin.timestamp + timedelta(weeks=data.repeat_weeks) > now() + timedelta(days=30):
        raise Problem(422, "All departures must fall within 30 days.")
    result = _publish(db, user, data, settings)
    for week in range(1, data.repeat_weeks + 1):

        def shift(stop, weeks=week):
            return stop.model_copy(update={"timestamp": stop.timestamp + timedelta(weeks=weeks)})

        _publish(
            db,
            user,
            data.model_copy(
                update={
                    "origin": shift(data.origin),
                    "destination": shift(data.destination),
                    "via": [shift(stop) for stop in data.via],
                }
            ),
            settings,
        )
    return result


def _publish(db, user, data, settings):
    if not user["verified"]:
        raise Problem(403, "Complete driver verification first.")
    ride_id = uid()
    db(
        """INSERT INTO rides(id,driver_id,origin,destination,pickup,dropoff,departure,arrival,
        model,color,luggage,note,capacity,price,currency)
        VALUES(:id,:driver,:origin,:destination,:pickup,:dropoff,:departure,:arrival,
        :model,:color,:luggage,:note,:capacity,:price,'INR')""",
        id=ride_id,
        driver=user["id"],
        origin=data.origin.city_id,
        destination=data.destination.city_id,
        pickup=data.origin.meeting_point,
        dropoff=data.destination.meeting_point,
        departure=data.origin.timestamp.astimezone(UTC),
        arrival=data.destination.timestamp.astimezone(UTC),
        model=data.model,
        color=data.color,
        luggage=data.luggage,
        note=data.note,
        capacity=data.total_seats,
        price=data.price_minor,
    )
    for i, stop in enumerate(data.via):
        db(
            "INSERT INTO waypoints VALUES(:ride,:pos,:city,:point,:ts)",
            ride=ride_id,
            pos=i,
            city=stop.city_id,
            point=stop.meeting_point,
            ts=stop.timestamp.astimezone(UTC),
        )
    db(
        """UPDATE rides SET approval=:approval,verified_only=:verified,preferences=:prefs,
          fee_bps=:fee,commission_bps=:commission WHERE id=:id""",
        id=ride_id,
        approval=data.approval,
        verified=data.verified_only,
        prefs=", ".join(data.preferences),
        fee=getattr(settings, "cancellation_fee_bps", 0),
        commission=getattr(settings, "commission_bps", 0),
    )
    stops = [data.origin, *data.via, data.destination]
    for index, src in enumerate(stops[:-1]):
        for dst in stops[index + 1 :]:
            db(
                """INSERT INTO notices(id,owner,body,created)
                SELECT :prefix || owner,owner,:body,:ts FROM watches w
                WHERE w.origin=:src AND w.destination=:dst AND w.owner<>:me
                AND NOT EXISTS(SELECT 1 FROM blocks b WHERE
                (b.owner=w.owner AND b.subject=:me) OR (b.owner=:me AND b.subject=w.owner))""",
                prefix=uid(),
                body=f"New ride: {city(src.city_id, db)['name']} to "
                + f"{city(dst.city_id, db)['name']} on "
                + str(src.timestamp.astimezone(IST).date()),
                ts=now(),
                src=src.city_id,
                dst=dst.city_id,
                me=user["id"],
            )
    return detail(db, ride_id)


def detail(db, ride_id):
    result = summary(lookup(db, ride_id), db)
    result["via"] = [
        {
            "city": city(r["city"], db),
            "meeting_point": r["point"],
            "timestamp": r["arrival"].astimezone(IST).isoformat(),
        }
        for r in db("SELECT * FROM waypoints WHERE ride_id=:id ORDER BY position", id=ride_id)
    ]
    return result


def public_detail(db, ride_id, token):
    result = detail(db, ride_id)
    ride = lookup(db, ride_id)
    result["options"] = journey.options(db, ride)
    result["profile"] = members.public(db, ride["driver_id"])
    viewer = (
        db(
            """SELECT account_id FROM sessions WHERE digest=:key AND expires>:ts""",
            key=digest(token),
            ts=now(),
        ).fetchone()
        if token
        else None
    )
    if not viewer:
        result["action"] = "login"
        return result
    me = viewer["account_id"]
    result["favourite"] = bool(
        db("SELECT 1 FROM favourites WHERE owner=:me AND ride_id=:id", me=me, id=ride_id).fetchone()
    )
    driver = db("SELECT driver_id FROM rides WHERE id=:id", id=ride_id).fetchone()["driver_id"]
    if driver == me:
        action = "manage"
    elif db(
        "SELECT 1 FROM bookings WHERE rider=:me AND ride_id=:ride AND " + ACTIVE,
        me=me,
        ride=ride_id,
        now=now(),
    ).fetchone():
        action = "booking"
    elif blocked(db, me, driver):
        action = "unavailable"
    else:
        action = "reserve"
    result["action"] = action
    return result


def routes(db):
    current = now()
    rows = db(
        f"""SELECT origin,destination,departure,price,available FROM (
      SELECT r.origin,r.destination,r.departure,r.price,
       {AVAILABLE} AS available
      FROM rides r WHERE {PUBLIC} AND NOT r.cancelled
        AND r.departure>:now AND r.departure<:end
    ) inventory WHERE available>0 ORDER BY departure,origin,destination""",
        fixtures=getattr(db, "fixtures", True),
        now=current,
        end=datetime.combine(
            current.astimezone(IST).date() + timedelta(days=31), time.min, IST
        ).astimezone(UTC),
    )
    groups = {}
    for row in rows:
        day = row["departure"].astimezone(IST).date()
        key = (row["origin"], row["destination"])
        if key not in groups and len(groups) == 3:
            continue
        item = groups.setdefault(
            key,
            {
                "origin": city(key[0], db),
                "destination": city(key[1], db),
                "departure_date": day,
                "seats": 0,
                "price_minor": row["price"],
                "currency": "INR",
            },
        )
        if item["departure_date"] == day:
            item["price_minor"] = min(item["price_minor"], row["price"])
            item["seats"] += row["available"]

    return {"items": list(groups.values())}


def segment_search(db, query, start):
    # Include overnight rides where the selected pickup is on the search date.
    candidates = db(
        SELECT
        + f"""
      WHERE {PUBLIC} AND NOT cancelled
        AND departure>:now AND departure<:end AND arrival>=:start
      AND (origin=:src OR EXISTS(SELECT 1 FROM waypoints w WHERE w.ride_id=r.id AND w.city=:src))
      AND (destination=:dst OR EXISTS(
       SELECT 1 FROM waypoints w WHERE w.ride_id=r.id AND w.city=:dst))
    """,
        now=now(),
        fixtures=getattr(db, "fixtures", True),
        start=start,
        end=start + timedelta(days=1),
        src=query.origin_city_id,
        dst=query.destination_city_id,
        identity_scope=getattr(db, "identity_scope", "local"),
    ).fetchall()
    hits = []
    for r in candidates:
        stops = journey.legs(db, r)
        ids = [x[0] for x in stops]
        a = ids.index(query.origin_city_id)
        b = ids.index(query.destination_city_id)
        if a >= b or (query.via_city_id and query.via_city_id not in ids[a + 1 : b]):
            continue
        if (
            not start + timedelta(hours=query.after_hour or 0)
            <= stops[a][2]
            < start + timedelta(days=1)
        ):
            continue
        price = journey.price(r["price"], a, b, len(ids) - 1)
        if query.max_price and price > query.max_price:
            continue
        available = len(journey.free(db, r, a, b))
        if available < query.passengers:
            continue
        result = summary(r, db)
        result.update(journey.segment(db, {"first_leg": a, "last_leg": b}, r))
        result["available_seats"] = available
        result["price_per_seat"]["amount_minor"] = price
        if a or b != len(ids) - 1:
            result["segment"] = f"{a}-{b}"
        hits.append(result)
    hits.sort(
        key=lambda item: (
            item["price_per_seat"]["amount_minor"] if query.sort == "price" else 0,
            item["origin"]["timestamp"],
            item["id"],
        )
    )
    end = query.cursor + 50
    return {"items": hits[query.cursor : end], "next_cursor": str(end) if len(hits) > end else None}


def search(db, query):
    for key in (query.origin_city_id, query.destination_city_id, query.via_city_id):
        if key:
            city(key, db)
    day = query.departure_date or (now().astimezone(IST).date() + timedelta(days=1))
    start = datetime.combine(day, time.min, IST).astimezone(UTC)
    if query.origin_city_id and query.destination_city_id:
        return segment_search(db, query, start)
    sql = (
        SELECT
        + f"""
    WHERE {PUBLIC} AND NOT cancelled
       AND departure>:now AND departure>=:start AND departure<:end"""
    )
    params = {
        "identity_scope": getattr(db, "identity_scope", "local"),
        "fixtures": getattr(db, "fixtures", True),
        "now": now(),
        "start": start,
        "end": start + timedelta(days=1),
    }
    for key in ("origin", "destination"):
        value = getattr(query, key + "_city_id")
        if value:
            sql += f" AND {key}=:{key}"
            params[key] = value
    if query.max_price is not None:
        sql += " AND price<=:price_limit"
        params["price_limit"] = query.max_price
    if query.after_hour is not None:
        params["start"] = start + timedelta(hours=query.after_hour)
    if query.via_city_id:
        sql += " AND EXISTS(SELECT 1 FROM waypoints WHERE ride_id=r.id AND city=:via)"
        params["via"] = query.via_city_id
    order = "price,departure,id" if query.sort == "price" else "departure,id"
    rows = db(
        f"SELECT * FROM ({sql}) s WHERE available>=:count ORDER BY {order} LIMIT 51 OFFSET :skip",
        **params,
        count=query.passengers,
        skip=query.cursor,
    ).fetchall()
    return {
        "items": [summary(row, db) for row in rows[:50]],
        "next_cursor": str(query.cursor + 50) if len(rows) > 50 else None,
    }


def mine(db, user):
    rows = db(
        SELECT + " WHERE driver_id=:driver ORDER BY departure DESC",
        identity_scope=getattr(db, "identity_scope", "local"),
        driver=user["id"],
        now=now(),
    )
    return {
        "items": [
            {**summary(row, db), "manifest": journey.manifest(db, row["id"])}
            for row in rows.fetchall()
        ],
        "next_cursor": None,
    }


def lock(db, ride_id):
    # Serialize inventory changes before reading capacity in a new READ COMMITTED statement.
    db("UPDATE rides SET capacity=capacity WHERE id=:id", id=ride_id)


def cancel(db, user, ride_id):
    lock(db, ride_id)
    row = lookup(db, ride_id, private=True)
    if row["driver_id"] != user["id"]:
        raise Problem(404, "Ride unavailable.")
    if row["departure"] <= now() or row["available"] != row["capacity"]:
        raise Problem(409, "Only upcoming rides without reservations can be withdrawn.")
    db("UPDATE rides SET cancelled=true WHERE id=:id", id=ride_id)
    return {"cancelled": True}
