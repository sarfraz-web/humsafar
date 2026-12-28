import secrets
from datetime import timedelta

from app.market import community, identity, journey, rewards, rides
from app.market.accounts import Problem, uid
from app.market.contracts import now


def view(row):
    state = row["state"]
    if state == "held" and row["expires"] <= now():
        state = "expired"
    if state == "held" and row["decision"] == "pending":
        state = "requested"
    if row["decision"] == "rejected":
        state = "declined"
    return {
        "discount": row["discount"],
        "numbers": row["seat_numbers"],
        "boarding": row["boarding"],
        "fee": row["fee"],
        "code": row["check_code"]
        if state == "confirmed" and row["boarding"] == "waiting"
        else None,
        "id": row["id"],
        "ride_id": row["ride_id"],
        "seats": row["seats"],
        "state": state,
        "expires": row["expires"].isoformat(),
        "total": {"amount_minor": row["amount"], "currency": row["currency"]},
    }


def mine(db, user):
    rows = db(
        "SELECT * FROM bookings WHERE rider=:id ORDER BY expires DESC", id=user["id"]
    ).fetchall()
    inventory = db(
        rides.SELECT + " WHERE r.id IN (SELECT ride_id FROM bookings WHERE rider=:id)",
        identity_scope=getattr(db, "identity_scope", "local"),
        id=user["id"],
        now=now(),
    )
    details = {row["id"]: row for row in inventory}
    return {
        "items": [
            {
                **view(row),
                "quote": charge(row, details[row["ride_id"]]),
                "deadline": details[row["ride_id"]]["departure"].isoformat(),
                "ride": {
                    **rides.summary(details[row["ride_id"]], db),
                    **journey.segment(db, row, details[row["ride_id"]]),
                },
            }
            for row in rows
        ],
        "next_cursor": None,
    }


def owned(db, user, booking_id):
    params = {"id": booking_id, "rider": user["id"]}
    where = " WHERE id=:id AND rider=:rider"
    db("UPDATE bookings SET seats=seats" + where, **params)
    row = db("SELECT * FROM bookings" + where, **params).fetchone()
    if not row:
        raise Problem(404, "Reservation not found.")
    return row


def reserve(db, user, ride_id, seats, key, data=None, settings=None):
    rides.lock(db, ride_id)
    previous = db(
        "SELECT * FROM bookings WHERE rider=:rider AND request_key=:key",
        rider=user["id"],
        key=key,
    ).fetchone()
    first = getattr(data, "first_leg", 0)
    last = getattr(data, "last_leg", None)
    numbers = getattr(data, "numbers", [])
    promo = getattr(data, "promo", "").upper()
    if previous:
        if (
            previous["promo"] != promo
            or previous["ride_id"] != ride_id
            or previous["seats"] != seats
            or previous["first_leg"] != first
            or (last and previous["last_leg"] != last)
            or (numbers and previous["seat_numbers"] != "".join(map(str, sorted(numbers))))
        ):
            raise Problem(409, "Request key already used.")
        return view(previous)
    ride = rides.lookup(db, ride_id)
    if ride["driver_id"] == user["id"]:
        raise Problem(403, "You cannot book your own ride.")
    if community.blocked(db, user["id"], ride["driver_id"]):
        raise Problem(403, "Booking unavailable.")
    if ride["verified_only"] or getattr(settings, "app_environment", "") == "production":
        profile = identity.settings(db, user, settings)
        if not profile["mobile_linked"] and (
            settings.app_environment != "test"
            or not profile["phone_verified"]
            or not profile["email_verified"]
        ):
            raise Problem(403, "Verify your mobile number on your dashboard first.")
    count = len(journey.legs(db, ride)) - 1
    last = last or count
    if not first < last <= count:
        raise Problem(422, "Invalid pickup or drop-off.")
    available = journey.free(db, ride, first, last)
    if len(available) < seats:
        raise Problem(409, "There are no longer enough seats.")
    if db(
        "SELECT id FROM bookings WHERE rider=:rider AND ride_id=:ride AND " + rides.ACTIVE,
        rider=user["id"],
        ride=ride_id,
        now=now(),
    ).fetchone():
        raise Problem(409, "You already have a reservation. Check your dashboard.")
    if numbers and (
        len(numbers) != seats or len(set(numbers)) != seats or not set(numbers) <= set(available)
    ):
        raise Problem(409, "Choose available seats.")
    price = journey.price(ride["price"], first, last, count)
    if getattr(data, "expected_price", None) not in (None, price):
        raise Problem(409, "The fare changed. Reload this ride before booking.")
    discount, referrer = rewards.quote(
        db, user["id"], ride["driver_id"], promo, price * seats, settings
    )
    chosen = "".join(map(str, sorted(numbers or available[:seats])))
    if ride["approval"]:
        community.notify(db, ride["driver_id"], "New booking request. Review your ride.")
    row = db(
        """INSERT INTO bookings(id,rider,ride_id,seats,amount,currency,state,expires,request_key,
        decision,seat_numbers,first_leg,last_leg,check_code,promo,discount,referrer)
        VALUES(:id,:rider,:ride,:seats,:amount,'INR','held',:expires,:key,
        :decision,:chosen,:first,:last,:code,:promo,:discount,:referrer) RETURNING *""",
        id=uid(),
        rider=user["id"],
        ride=ride_id,
        seats=seats,
        amount=seats * price - discount,
        promo=promo,
        discount=discount,
        referrer=referrer,
        decision="pending" if ride["approval"] else "accepted",
        chosen=chosen,
        first=first,
        last=last,
        code=f"{secrets.randbelow(1000000):06d}",
        key=key,
        expires=min(now() + timedelta(minutes=30 if ride["approval"] else 10), ride["departure"]),
    ).fetchone()
    return view(row)


def charge(row, ride):
    if row["state"] == "confirmed" and now() >= ride["departure"] - timedelta(hours=24):
        return row["amount"] * ride["fee_bps"] // 10000
    return row["fee"]


def cancel(db, user, booking_id, demo, expected_fee=None):
    row = owned(db, user, booking_id)
    state = view(row)["state"]
    if state in ("declined", "cancelled", "refund_pending", "refunded", "expired"):
        return view(row)
    ride = rides.lookup(db, row["ride_id"], private=True)
    if ride["departure"] <= now():
        raise Problem(409, "This ride has departed.")
    fee = charge(row, ride)
    if fee != (expected_fee or 0):
        raise Problem(409, "Cancellation fee changed. Refresh and review the new refund first.")
    community.notify(db, user["id"], "Reservation cancelled.")
    driver = ride["driver_id"]
    community.notify(db, driver, "A passenger cancelled a reservation.")
    target = "cancelled"
    if state == "confirmed":
        if demo and (row["order_id"] or "").startswith("local_"):
            target = "refunded"
            community.notify(db, user["id"], "Local sandbox refund completed.")
        elif not demo or row["order_id"]:
            target = "refund_pending"
    return view(
        db(
            "UPDATE bookings SET state=:state,fee=:fee WHERE id=:id RETURNING *",
            fee=fee,
            state=target,
            id=booking_id,
        ).fetchone()
    )
