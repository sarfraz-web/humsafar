"""Prove ownership of a legacy account before initiating mobile verification."""

import re
import secrets
from datetime import timedelta

from app.market.accounts import Problem, digest, password_hash
from app.market.contracts import now

ELIGIBLE = """SELECT a.id,a.password_hash FROM accounts a
 WHERE NOT EXISTS (SELECT 1 FROM mobile_logins m WHERE m.owner=a.id)
 AND NOT EXISTS (SELECT 1 FROM restrictions r WHERE r.owner=a.id
 AND (r.expires IS NULL OR r.expires>:ts)) AND a.id<>'demo'"""
DENIED = "Cannot verify this unlinked account. Check your details or contact support."


def issue(db, owner):
    ts = now()
    if not db(ELIGIBLE + " AND a.id=:o", o=owner, ts=ts).fetchone():
        raise Problem(409, "Account unavailable for recovery.")
    code = "HS-" + secrets.token_urlsafe(24)
    db(
        """INSERT INTO challenges VALUES(:o,'mobile-recovery',:proof,:end,1)
        ON CONFLICT(owner,purpose) DO UPDATE SET digest=:proof,expires=:end,attempts=1""",
        o=owner,
        proof=digest(code),
        end=ts + timedelta(minutes=15),
    )
    db("DELETE FROM mobile_codes WHERE purpose='recover' AND subject=:o", o=owner)
    return code


def identify(db, data, ts):
    row = db(
        ELIGIBLE + " AND a.email=:email", email=(data.email or "").casefold(), ts=ts
    ).fetchone()
    proof = data.proof.get_secret_value() if data.proof else ""
    owner = row["id"] if row else ""
    if data.support:
        grant = db(
            """SELECT digest,expires FROM challenges WHERE owner=:o
            AND purpose='mobile-recovery' AND expires>:ts""",
            o=owner,
            ts=ts,
        ).fetchone()
        if grant and secrets.compare_digest(grant["digest"], digest(proof)):
            return owner, min(ts + timedelta(minutes=5), grant["expires"])
    else:
        stored = row["password_hash"] if row else ""
        valid = bool(re.fullmatch("[a-f0-9]{160}", stored))
        candidate = password_hash(proof, stored[:32] if valid else "0" * 32)
        if (
            valid
            and secrets.compare_digest(stored[32:], candidate)
            and not db("SELECT 1 FROM moderators WHERE owner=:o", o=owner).fetchone()
        ):
            return owner, ts + timedelta(minutes=5)
    raise Problem(403, DENIED)


def finish(db, owner):
    if not db(ELIGIBLE + " AND a.id=:o", o=owner, ts=now()).fetchone():
        raise Problem(403, DENIED)
    db("UPDATE accounts SET password_hash='!' WHERE id=:o", o=owner)
    db("DELETE FROM sessions WHERE account_id=:o", o=owner)
    db(
        "DELETE FROM challenges WHERE owner=:o AND purpose IN ('device','reset','mobile-recovery')",
        o=owner,
    )
    db("DELETE FROM mobile_codes WHERE subject=:o", o=owner)
