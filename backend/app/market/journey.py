"""Trip state changes. A ride row serializes all seat and itinerary changes."""

from datetime import UTC, timedelta
from typing import Literal

from pydantic import AwareDatetime, Field

from app.market.accounts import Problem, uid
from app.market.community import notify
from app.market.contracts import IST, Input, Label, now


class Change(Input):
    action: Literal["accept", "reject", "start", "board", "absent", "complete"]
    booking_id: str | None = Field(default=None, pattern="^[0-9a-f]{32}$")
    code: str | None = Field(default=None, pattern="^[0-9]{6}$")


class Edit(Input):
    departure: AwareDatetime
    pickup: Label
    seats: int = Field(ge=1, le=4, strict=True)
    price_minor: int = Field(ge=100, le=1000000, strict=True)


def audit(db, actor, action, subject):
    db(
        "INSERT INTO activity VALUES(:id,:actor,:action,:subject,:ts)",
        id=uid(),
        actor=actor,
        action=action,
        subject=subject,
        ts=now(),
    )


def own(db, user, ride_id):
    ride = db(
        """UPDATE rides SET capacity=capacity WHERE id=:id AND driver_id=:me
        AND NOT cancelled RETURNING *""",
        id=ride_id,
        me=user["id"],
    ).fetchone()
    if not ride:
        raise Problem(404, "Ride unavailable.")
    return ride


def party(db, ride_id):
    return db(
        """SELECT b.*,a.display_name FROM bookings b JOIN accounts a ON b.rider=a.id
         WHERE b.ride_id=:id AND (b.state='confirmed' OR (b.state='held' AND b.expires>:ts))
         ORDER BY b.expires""",
        id=ride_id,
        ts=now(),
    ).fetchall()


def manifest(db, ride_id):
    stops = legs(db, db("SELECT * FROM rides WHERE id=:id", id=ride_id).fetchone())
    return [
        {
            "id": b["id"],
            "name": b["display_name"],
            "code_required": bool(b["check_code"]),
            "route": stops[b["first_leg"]][0]
            + " to "
            + stops[min(len(stops) - 1, b["last_leg"])][0],
            "seats": b["seats"],
            "numbers": b["seat_numbers"],
            "status": b["decision"] if b["state"] == "held" else b["boarding"],
            "first": b["first_leg"],
            "last": b["last_leg"],
        }
        for b in party(db, ride_id)
    ]


def change(db, user, ride_id, data):
    r = own(db, user, ride_id)
    ts = now()
    act = data.action
    people = party(db, ride_id)
    target = next((b for b in people if b["id"] == data.booking_id), None)
    if act in ("accept", "reject"):
        if not target or target["state"] != "held" or target["decision"] != "pending":
            raise Problem(409, "Request has already been handled or expired.")
        accepted = act == "accept"
        if accepted and (ts >= r["departure"] or r["phase"] != "scheduled"):
            raise Problem(409, "This ride has departed.")
        db(
            """UPDATE bookings SET decision=:decision,state=:state,expires=:expiry
         WHERE id=:id""",
            decision="accepted" if accepted else "rejected",
            state="held" if accepted else "cancelled",
            expiry=min(ts + timedelta(minutes=10), r["departure"]),
            id=target["id"],
        )
        notify(
            db,
            target["rider"],
            "Request accepted. Complete checkout now."
            if accepted
            else "Driver declined your request.",
        )
    elif act in ("start", "complete"):
        if act == "start":
            if r["phase"] != "scheduled" or ts < r["departure"]:
                raise Problem(409, "Start the ride at or after departure.")
        else:
            if r["phase"] != "started" or ts < r["arrival"]:
                raise Problem(409, "Complete the ride after the scheduled arrival.")
            if any(b["boarding"] == "waiting" for b in people):
                raise Problem(409, "Record boarding or absence for every passenger first.")
        db(
            "UPDATE rides SET phase=:phase WHERE id=:id",
            phase="started" if act == "start" else "completed",
            id=ride_id,
        )
        for b in people:
            if act == "complete" and b["boarding"] == "aboard" and b["referrer"]:
                notify(
                    db, b["referrer"], "Referral credit earned. Use THANKS on your next demo ride."
                )
            notify(db, b["rider"], "Ride started." if act == "start" else "Ride completed.")
    else:
        if (
            not target
            or target["state"] != "confirmed"
            or target["boarding"] != "waiting"
            or r["phase"] != "started"
        ):
            raise Problem(409, "Passenger is not waiting on an active ride.")
        if act == "absent":
            pickup = r["departure"]
            if target["first_leg"]:
                pickup = db(
                    "SELECT arrival FROM waypoints WHERE ride_id=:id AND position=:pos",
                    id=ride_id,
                    pos=target["first_leg"] - 1,
                ).fetchone()["arrival"]
            if ts < pickup + timedelta(minutes=15):
                raise Problem(409, "Wait 15 minutes after the scheduled pickup.")
        elif target["check_code"] and target["check_code"] != data.code:
            raise Problem(422, "Ask the passenger for their boarding code.")
        db(
            "UPDATE bookings SET boarding=:state WHERE id=:id",
            id=target["id"],
            state="aboard" if act == "board" else "no_show",
        )
        notify(
            db,
            target["rider"],
            "Boarding confirmed."
            if act == "board"
            else "Marked absent. Use Safety and support to dispute.",
        )
    audit(
        db,
        user["id"],
        act,
        target["id"] if target and act not in ("start", "complete") else ride_id,
    )
    return {"saved": True}


def edit(db, user, ride_id, data):
    r = own(db, user, ride_id)
    people = party(db, ride_id)
    start = data.departure.astimezone(UTC)
    delta = start - r["departure"]
    if (
        r["phase"] != "scheduled"
        or r["departure"] <= now()
        or not now() < start <= now() + timedelta(days=30)
    ):
        raise Problem(409, "Choose an upcoming departure within 30 days.")
    if any(b["state"] == "held" for b in people):
        raise Problem(409, "Wait for active requests and checkouts to finish.")
    if any(
        not b["seat_numbers"]
        and data.seats < r["capacity"]
        or any(int(seat) > data.seats for seat in b["seat_numbers"])
        for b in people
    ):
        raise Problem(409, "A reserved seat would be removed.")
    if people and start < r["departure"]:
        raise Problem(409, "A booked journey cannot leave earlier.")
    db(
        """UPDATE rides SET departure=:start,arrival=:end,pickup=:point,
        capacity=:capacity,price=:price
        WHERE id=:id""",
        start=start,
        end=r["arrival"] + delta,
        point=data.pickup,
        capacity=data.seats,
        price=data.price_minor,
        id=ride_id,
    )
    for stop in db(
        "SELECT position,arrival FROM waypoints WHERE ride_id=:id", id=ride_id
    ).fetchall():
        db(
            "UPDATE waypoints SET arrival=:ts WHERE ride_id=:id AND position=:pos",
            ts=stop["arrival"] + delta,
            id=ride_id,
            pos=stop["position"],
        )
    for b in people:
        notify(
            db, b["rider"], "Ride updated. Check your pickup and time. Your paid fare is unchanged."
        )
    audit(db, user["id"], "edit", ride_id)
    return {"saved": True}


def legs(db, ride):
    stops = [(ride["origin"], ride["pickup"], ride["departure"])]
    stops.extend(
        (w["city"], w["point"], w["arrival"])
        for w in db(
            "SELECT * FROM waypoints WHERE ride_id=:ride ORDER BY position", ride=ride["id"]
        )
    )
    stops.append((ride["destination"], ride["dropoff"], ride["arrival"]))
    return stops


def price(amount, first, last, count):
    # Distribute the remainder once across legs so all consecutive legs add up.
    return max(1, amount * last // count - amount * first // count)


def free(db, ride, first, last, people=None):
    seats = set(range(1, ride["capacity"] + 1))
    legacy = 0
    for b in party(db, ride["id"]) if people is None else people:
        if b["first_leg"] < last and b["last_leg"] > first:
            if b["seat_numbers"]:
                seats.difference_update(map(int, b["seat_numbers"]))
            else:
                legacy += b["seats"]
    return sorted(seats)[legacy:]


def options(db, ride):
    stops = legs(db, ride)
    n = len(stops) - 1
    people = party(db, ride["id"])
    return [
        {
            "first": i,
            "last": j,
            "origin": stops[i][0],
            "destination": stops[j][0],
            "price": price(ride["price"], i, j, n),
            "available": free(db, ride, i, j, people),
        }
        for i in range(n)
        for j in range(i + 1, n + 1)
    ]


def segment(db, b, ride):
    from app.market.contracts import city

    stops = legs(db, ride)

    def point(stop):
        return {
            "city": city(stop[0], db),
            "meeting_point": stop[1],
            "timestamp": stop[2].astimezone(IST).isoformat(),
        }

    return {
        "origin": point(stops[b["first_leg"]]),
        "destination": point(stops[min(b["last_leg"], len(stops) - 1)]),
    }
