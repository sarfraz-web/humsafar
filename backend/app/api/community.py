import asyncio
from typing import Literal

from fastapi import APIRouter, Request
from fastapi.responses import StreamingResponse
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.market import COOKIE, DB, User, current, demo, fixtures
from app.market import community, identity, journey, members, push, safety
from app.market.accounts import digest
from app.market.contracts import now

router = APIRouter(prefix="/api/v1")


@fixtures.post("/auth/challenge")
def challenge(request: Request, db: DB, data: identity.Challenge):
    user = None if data.purpose == "reset" else current(request, db)
    return identity.challenge(
        db,
        user,
        data,
        demo(request) and db_is_local(request),
        request.cookies.get("humsafar_device", ""),
        request.app.state.settings,
    )


def db_is_local(request):
    return request.app.state.dependencies.database.dialect.name == "sqlite"


@router.get("/me/settings")
def settings(request: Request, db: DB, user: User):
    return identity.settings(db, user, request.app.state.settings)


@router.post("/me/profile")
def update(db: DB, user: User, data: identity.Profile):
    return identity.update(db, user, data)


@router.post("/me/vehicles")
def save_vehicle(db: DB, user: User, data: identity.Vehicle):
    return identity.vehicle(db, user, data)


@router.post("/me/vehicles/{vehicle_id}/remove")
def remove_vehicle(db: DB, user: User, vehicle_id: str):
    return identity.remove(db, user, vehicle_id)


@router.get("/me/payouts")
def payouts(request: Request, db: DB, user: User):
    return community.payouts(db, user) if demo(request) else {"items": []}


@router.get("/me/inbox")
def inbox(db: DB, user: User):
    return community.inbox(db, user)


@router.get("/me/events")
def updates(request: Request, user: User):
    engine = request.app.state.dependencies.database
    token = digest(request.cookies[COOKIE])
    owner = user["id"]

    def snapshot():
        with Session(engine) as session, session.begin():

            def query(sql, **values):
                return session.execute(text(sql), values).mappings()

            if not query(
                """SELECT 1 FROM sessions WHERE digest=:token
                         AND account_id=:owner AND expires>:ts""",
                token=token,
                owner=owner,
                ts=now(),
            ).fetchone():
                return None
            return community.revision(query, owner)

    async def changes():
        previous = None
        for tick in range(30):
            if await request.is_disconnected():
                return
            value = await asyncio.to_thread(snapshot)
            if value is None:
                yield "event: expired\ndata: expired\n\n"
                return
            if value != previous:
                yield f"data: {value}\n\n"
                previous = value
            elif tick % 5 == 0:
                yield ": heartbeat\n\n"
            await asyncio.sleep(2)

    return StreamingResponse(
        changes(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"},
    )


@router.post("/me/read")
def mark_read(db: DB, user: User):
    return community.mark_read(db, user)


@router.post("/bookings/{booking_id}/interact")
def interact(db: DB, user: User, booking_id: str, data: community.Interaction):
    return community.interact(db, user, booking_id, data)


@router.get("/admin")
def admin(db: DB, user: User):
    return community.admin(db, user)


@router.post("/admin/{action}/{resource}")
def moderate(
    request: Request,
    db: DB,
    user: User,
    action: Literal["resolve", "escalate", "correct", "uphold", "settle"],
    resource: str,
):
    result = community.moderate(db, user, action, resource, demo(request))
    journey.audit(db, user["id"], action, resource)
    return result


@router.get("/me/library")
def library(request: Request, db: DB, user: User):
    return members.library(db, user, request.cookies[COOKIE])


@router.post("/me/library")
def save(request: Request, db: DB, user: User, data: members.Save):
    return members.save(db, user, data, request.cookies[COOKIE])


@router.get("/admin/operations")
def operations(db: DB, user: User):
    return members.operations(db, user)


@router.post("/admin/access")
def access(db: DB, user: User, data: members.Restrict):
    return members.moderate(db, user, data)


@router.post("/admin/pairs")
def pairs(db: DB, user: User, data: members.PairDecision):
    return members.review_pair(db, user, data)


@router.get("/me/safety")
def safety_panel(db: DB, user: User):
    return safety.panel(db, user)


@router.post("/me/photo")
def photo(db: DB, user: User, data: safety.Photo):
    return safety.photo(db, user, data)


@router.post("/me/contact")
def contact(db: DB, user: User, data: safety.Contact):
    return safety.contact(db, user, data)


@router.post("/me/push")
def device(request: Request, db: DB, user: User, data: push.Device):
    return push.register(db, digest(request.cookies[COOKIE]), request.app.state.sender, data)
