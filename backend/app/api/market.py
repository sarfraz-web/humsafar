from typing import Annotated

from fastapi import APIRouter, Depends, Header, Query, Request, Response
from redis.exceptions import RedisError
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.market import (
    accounts,
    bookings,
    directions,
    driver_checks,
    identity,
    journey,
    mobile,
    payments,
    places,
    rides,
)
from app.market.accounts import Problem
from app.market.contracts import Cancellation, Login, Offer, Register, Reservation, Search

router = APIRouter(prefix="/api/v1")
fixtures = APIRouter(prefix="/api/v1")
COOKIE = "humsafar_session"


def transaction(request: Request, response: Response):
    response.headers["Cache-Control"] = "no-store"
    if request.method == "POST" and not request.url.path.endswith(
        ("/webhooks/razorpay", "/webhooks/identity-relay")
    ):
        if request.headers.get("origin") not in request.app.state.settings.allowed_origins:
            raise Problem(403, "Untrusted origin.")
    engine = request.app.state.dependencies.database
    if engine is None:
        raise Problem(503, "Database unavailable.")
    try:
        with Session(engine) as session, session.begin():
            if engine.dialect.name == "sqlite":
                session.execute(text("BEGIN IMMEDIATE" if request.method == "POST" else "BEGIN"))

            def query(statement, **params):
                result = session.execute(text(statement), params)
                return result.mappings() if result.returns_rows else None

            query.identity_scope = driver_checks.scope(request.app.state.settings)
            query.fixtures = request.app.state.settings.app_environment == "test"
            yield query
    except IntegrityError as exc:
        raise Problem(409, "Conflict with an existing record.") from exc


DB = Annotated[object, Depends(transaction, scope="function")]


def current(request: Request, db: DB):
    user = accounts.profile(db, request.cookies.get(COOKIE, ""))
    if request.method == "POST":
        journey_action = request.url.path.endswith("/journey")
        request.app.state.limits.check(
            "journey" if journey_action else "write", user["id"], 24 if journey_action else 100
        )
    return user


User = Annotated[dict, Depends(current)]


def demo(request):
    return request.app.state.settings.app_environment != "production"


def throttle(request, identifier):
    request.app.state.limits.check("login", identifier, 10)
    cache = request.app.state.dependencies.redis
    if cache is not None:
        try:
            key = "auth:" + accounts.digest(identifier)
            count, _ = cache.pipeline().incr(key).expire(key, 60, nx=True).execute()
            if count > 10:
                raise Problem(429, "Try again in a minute.")
        except RedisError as exc:
            raise Problem(503, "Sign-in unavailable.") from exc
    elif not demo(request):
        raise Problem(503, "Sign-in unavailable.")


def sign_in(request, response, db, data):
    throttle(request, data.email.casefold())
    return signed_in(request, response, db, accounts.authenticate(db, data, demo(request)))


def signed_in(request, response, db, token):
    accounts.logout(db, request.cookies.get(COOKIE, ""))
    response.set_cookie(
        COOKIE,
        token,
        httponly=True,
        secure=not demo(request),
        samesite="lax",
        max_age=604800,
    )
    profile = accounts.profile(db, token)
    if demo(request) and request.app.state.dependencies.database.dialect.name == "sqlite":
        device = identity.remember_device(db, profile["id"])
        response.set_cookie(
            "humsafar_device", device, httponly=True, samesite="strict", max_age=604800
        )
    return profile


@fixtures.post("/auth/register", status_code=201)
def register(request: Request, response: Response, db: DB, data: Register):
    return sign_in(request, response, db, data)


@fixtures.post("/auth/login")
def login(request: Request, response: Response, db: DB, data: Login):
    return sign_in(request, response, db, data)


@router.get("/auth/otp/mode")
def otp_mode(request: Request):
    config = request.app.state.settings
    return {"local": mobile.local(config), "sandbox": demo(request)}


@router.post("/auth/otp/start")
def start_otp(request: Request, db: DB, data: mobile.Start):
    config = request.app.state.settings
    phone = mobile.number(config, data)
    if data.purpose == "recover":
        throttle(request, "recover:" + (data.email or "").casefold())
    throttle(request, "send:" + phone)
    request.app.state.limits.check("otp-send", "global", 50)
    return mobile.start(db, config, data, phone, request.cookies.get(COOKIE, ""))


@router.post("/auth/otp/confirm")
def confirm_otp(request: Request, response: Response, db: DB, data: mobile.Confirm):
    throttle(request, "confirm:" + data.ticket)
    token = mobile.confirm(db, request.app.state.settings, data, request.cookies.get(COOKIE, ""))
    if isinstance(token, Problem):
        response.status_code = token.status
        return {"detail": token.detail}
    if not token:
        response.status_code = 401
        return {"detail": "Invalid or expired OTP."}
    return signed_in(request, response, db, token)


@router.post("/auth/logout", status_code=204)
def logout(request: Request, response: Response, db: DB):
    accounts.logout(db, request.cookies.get(COOKIE, ""))
    response.delete_cookie(COOKIE)


@router.get("/me")
def me(user: User, request: Request, db: DB):
    return {**user, "demo": demo(request), "identity": driver_checks.status(db, user)}


@router.post("/me/verifications", status_code=201)
def verification(request: Request, db: DB, user: User):
    return driver_checks.start(db, user, request.app.state.settings)


@router.get("/cities")
def cities(request: Request, db: DB, q: Annotated[str, Query(max_length=80)] = ""):
    if len(q.strip()) >= 2:
        request.app.state.limits.check("cities", "provider", 180)
    return places.search(db, q)


@router.get("/routes")
def routes(db: DB):
    return rides.routes(db)


@router.get("/rides")
def search(db: DB, query: Annotated[Search, Query()]):
    return rides.search(db, query)


@router.post("/rides", status_code=201)
def publish(request: Request, db: DB, user: User, data: Offer):
    return rides.publish(db, user, data, request.app.state.settings)


@router.post("/rides/{ride_id}/journey")
def change(db: DB, user: User, ride_id: str, data: journey.Change):
    return journey.change(db, user, ride_id, data)


@router.post("/rides/{ride_id}/edit")
def edit(db: DB, user: User, ride_id: str, data: journey.Edit):
    return journey.edit(db, user, ride_id, data)


@router.get("/rides/{ride_id}")
def ride(request: Request, db: DB, ride_id: str):
    return {
        **rides.public_detail(db, ride_id, request.cookies.get(COOKIE, "")),
        "offers_enabled": demo(request)
        and request.app.state.settings.payment_mode == "local_sandbox",
        "estimates_enabled": bool(request.app.state.settings.google_maps_server_key),
    }


@router.post("/rides/{ride_id}/estimate")
def estimate(request: Request, db: DB, user: User, ride_id: str):
    return directions.estimate(db, user, ride_id, request.app.state.settings)


@router.post("/rides/{ride_id}/cancel")
def withdraw(db: DB, user: User, ride_id: str):
    return rides.cancel(db, user, ride_id)


@router.get("/me/rides")
def offers(db: DB, user: User):
    return rides.mine(db, user)


@router.post("/rides/{ride_id}/bookings", status_code=201)
def reserve(
    request: Request,
    db: DB,
    user: User,
    ride_id: str,
    data: Reservation,
    idempotency_key: Annotated[str, Header(min_length=8, max_length=100)],
):
    return bookings.reserve(
        db, user, ride_id, data.seats, idempotency_key, data, request.app.state.settings
    )


@router.get("/me/bookings")
def trips(db: DB, user: User):
    return bookings.mine(db, user)


@router.post("/bookings/{booking_id}/cancel")
def cancel(request: Request, db: DB, user: User, booking_id: str, data: Cancellation | None = None):
    return payments.cancel(
        db, user, booking_id, request.app.state.settings, data.expected_fee if data else None
    )


@router.post("/bookings/{booking_id}/payment-order")
def pay(request: Request, db: DB, user: User, booking_id: str):
    return payments.checkout(db, user, booking_id, request.app.state.settings)


@router.post("/bookings/{booking_id}/payment-result")
def result(request: Request, db: DB, user: User, booking_id: str, data: payments.Result):
    return payments.complete(db, user, booking_id, request.app.state.settings, data)


@router.post("/bookings/{booking_id}/payment-status")
def payment_status(request: Request, db: DB, user: User, booking_id: str):
    return payments.reconcile(db, user, booking_id, request.app.state.settings)


async def raw_body(request: Request):
    body = bytearray()
    async for part in request.stream():
        if len(body) + len(part) > 262144:
            raise Problem(413, "Event too large.")
        body.extend(part)
    return bytes(body)


@router.post("/webhooks/identity-relay", status_code=204)
def identity_relay(
    request: Request,
    db: DB,
    body: Annotated[bytes, Depends(raw_body)],
    x_humsafar_signature: Annotated[str, Header()] = "",
):
    driver_checks.relay(db, request.app.state.settings, body, x_humsafar_signature)


@router.post("/webhooks/razorpay", status_code=204)
def webhook(
    request: Request,
    db: DB,
    body: Annotated[bytes, Depends(raw_body)],
    x_razorpay_signature: Annotated[str, Header()] = "",
):
    settings = request.app.state.settings
    if payments.mode(settings) != "razorpay_test":
        raise Problem(503, "Razorpay webhook disabled.")
    secret = settings.razorpay_webhook_secret
    payments.capture(db, body, x_razorpay_signature, secret.get_secret_value() if secret else "")
