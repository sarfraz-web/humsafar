"""Optional on-demand driving estimate for published intercity stops."""

import json
import re
from datetime import timedelta

from app.market.accounts import Problem
from app.market.contracts import now
from app.market.provider_http import request
from app.market.rides import detail


def estimate(db, user, ride_id, settings):
    if not settings.google_maps_server_key:
        raise Problem(503, "Driving estimates are unavailable.")
    ride = detail(db, ride_id)
    ts = now()
    quota = db(
        """INSERT INTO challenges VALUES(:owner,'directions','',:end,1)
            ON CONFLICT(owner,purpose) DO UPDATE SET
            attempts=CASE WHEN challenges.expires<=:ts THEN 1 ELSE challenges.attempts+1 END,
            expires=CASE WHEN challenges.expires<=:ts THEN :end ELSE challenges.expires END
            RETURNING attempts""",
        owner=user["id"],
        end=ts + timedelta(hours=1),
        ts=ts,
    ).fetchone()
    if quota["attempts"] > 10:
        raise Problem(429, "Hourly route estimate limit reached.")

    def location(stop):
        return {"address": ", ".join((stop["meeting_point"], stop["city"]["name"], "India"))}

    payload = {
        "origin": location(ride["origin"]),
        "destination": location(ride["destination"]),
        "intermediates": [location(stop) for stop in ride["via"]],
        "travelMode": "DRIVE",
        "regionCode": "IN",
    }
    response = request(
        "routes.googleapis.com",
        "/directions/v2:computeRoutes",
        None,
        None,
        json.dumps(payload).encode(),
        extra={
            "X-Goog-Api-Key": settings.google_maps_server_key.get_secret_value(),
            "X-Goog-FieldMask": (
                "routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline"
            ),
        },
    )
    routes = response.get("routes")
    if isinstance(routes, list) and routes and isinstance(routes[0], dict):
        distance = routes[0].get("distanceMeters")
        duration = str(routes[0].get("duration", ""))
        if (
            isinstance(distance, int)
            and distance > 0
            and re.fullmatch(r"[0-9]+(?:\.[0-9]+)?s", duration)
        ):
            result = {"meters": distance, "seconds": round(float(duration[:-1]))}
            shape = routes[0].get("polyline")
            if isinstance(shape, dict):
                encoded = shape.get("encodedPolyline")
                if isinstance(encoded, str) and 0 < len(encoded) < 60000:
                    result["polyline"] = encoded
            return result
    raise Problem(502, "A driving estimate could not be calculated.")
