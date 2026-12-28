"""India-only city lookup. Keep provider references usable across restarts."""

from functools import lru_cache
from time import monotonic
from unicodedata import combining, normalize
from urllib.parse import urlencode

from app.market.accounts import Problem
from app.market.contracts import CITIES, MEETING_POINTS, city, now
from app.market.provider_http import request
from app.market.rides import PUBLIC


def fold(value):
    return "".join(c for c in normalize("NFKD", value.casefold()) if not combining(c))


@lru_cache(maxsize=256)
def fetch(term, period):
    query = urlencode({"countryCode": "IN", "language": "en", "count": 30, "name": term})
    data = request("geocoding-api.open-meteo.com", "/v1/search?" + query, None, None)
    items = data.get("results", [])
    if not isinstance(items, list) or data.get("error"):
        raise Problem(502, "City provider unavailable.")
    found = {}
    for row in items:
        if not isinstance(row, dict) or row.get("country_code") != "IN":
            continue
        if row.get("feature_code") not in ("PPL", "PPLA", "PPLA2", "PPLA3", "PPLA4", "PPLC"):
            continue
        name, region, district = (row.get(k, "") for k in ("name", "admin1", "admin2"))
        if not all(isinstance(v, str) and len(v) <= 120 for v in (name, region, district)):
            continue
        num = row.get("id")
        lat, lon = row.get("latitude"), row.get("longitude")
        if not name.strip() or not region.strip() or type(num) is not int or not 0 < num < 10**10:
            continue
        if not all(isinstance(n, (int, float)) for n in (lat, lon)) or not (
            6 <= lat <= 38 and 68 <= lon <= 98
        ):
            continue
        key = f"in-{num}"
        # Preserve existing ride links when the provider returns a legacy city.
        for alias, (_label, state) in CITIES.items():
            if fold(name) in {
                alias,
                {"bengaluru": "bangalore", "mysuru": "mysore"}.get(alias),
            } and (fold(region) == fold(state) or (alias == "delhi" and "delhi" in fold(region))):
                key = alias
                break
        found[key] = dict(
            id=key, name=name, region=region, district=district, latitude=lat, longitude=lon
        )
    return list(found.values())[:16]


def search(db, q):
    term = " ".join(q.split())
    live = []
    failed = False
    if len(term) >= 2 and not getattr(db, "fixtures", False):
        try:
            live = fetch(term.casefold(), int(monotonic() // 900))
        except Problem:
            failed = True
    for item in live:
        db(
            """INSERT INTO city_cache(id,name,region,district,latitude,longitude)
            VALUES(:id,:name,:region,:district,:latitude,:longitude)
            ON CONFLICT(id) DO NOTHING""",
            **item,
        )
    records = {item["id"]: item for item in live}
    cached = db("SELECT * FROM city_cache ORDER BY name,id").fetchall()
    for row in cached:
        records.setdefault(row["id"], dict(row))
    fixtures = getattr(db, "fixtures", False)
    active = set()
    if not term:
        for r in db(
            f"""SELECT origin,destination FROM rides r WHERE NOT cancelled
            AND departure>:ts AND {PUBLIC} ORDER BY departure""",
            ts=now(),
            fixtures=fixtures,
        ):
            active.update((r["origin"], r["destination"]))
    for key in CITIES:
        records.setdefault(key, city(key))
    needle = fold(term)
    keys = {item["id"] for item in live}
    items = []
    for key, item in records.items():
        point = MEETING_POINTS.get(key, "")
        if (
            needle
            and key not in keys
            and needle
            not in fold(" ".join((item["name"], item["region"], item.get("district", ""), point)))
        ):
            continue
        items.append({**item, "meeting_point": point, "active": key in active})
    if not term:
        items.sort(key=lambda i: (not i["active"], i["name"]))
    return {"items": items[:20] if term else items, "next_cursor": None, "unavailable": failed}
