"""Bounded provider requests. Never forward credentials to a redirect or expose error bodies."""

import base64
import json
from http.client import HTTPException, HTTPSConnection

from app.market.accounts import Problem


def request(host, path, username, password, body=None, content_type="application/json", extra=None):
    headers = {"Content-Type": content_type, **(extra or {})}
    if username is not None:
        basic = base64.b64encode(f"{username}:{password}".encode()).decode()
        headers["Authorization"] = "Basic " + basic
    conn = HTTPSConnection(host, timeout=5)
    try:
        conn.request("POST" if body is not None else "GET", path, body, headers)
        response = conn.getresponse()
        if response.status == 429:
            raise Problem(429, "Please wait before trying again.")
        if response.status == 404:
            raise Problem(502, "Provider record unavailable.")
        if response.status not in (200, 201, 202):
            raise Problem(502, "Provider request failed. Check the server configuration.")
        result = json.loads(response.read(65536))
        if isinstance(result, dict):
            return result
    except (HTTPException, OSError, ValueError):
        pass
    finally:
        conn.close()
    raise Problem(502, "Provider unavailable. Try again shortly.")
