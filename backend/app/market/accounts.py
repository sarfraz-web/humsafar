import hashlib
import secrets
from datetime import timedelta
from threading import BoundedSemaphore

from app.market.contracts import Register, now


class Problem(Exception):
    def __init__(self, status, detail):
        self.status = status
        self.detail = detail


def uid():
    return secrets.token_hex(16)


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


_hash_slots = BoundedSemaphore(2)


def password_hash(password, salt):
    if not _hash_slots.acquire(blocking=False):
        raise Problem(429, "Sign-in busy. Try again shortly.")
    try:
        return hashlib.scrypt(
            password.encode(), salt=bytes.fromhex(salt), n=2**17, r=8, p=1, maxmem=192 << 20
        ).hex()
    finally:
        _hash_slots.release()


def authenticate(db, data, demo):
    email = data.email.casefold()
    password = data.password.get_secret_value()
    if isinstance(data, Register):
        if demo and not email.endswith(("@example.com", "@example.test")):
            raise Problem(422, "Use a synthetic address ending in @example.test.")
        if not demo:
            code = data.invitation.get_secret_value() if data.invitation else ""
            accepted = db(
                "DELETE FROM invitations WHERE digest=:code AND expires>:now RETURNING digest",
                code=digest(code),
                now=now(),
            ).fetchone()
            if not accepted:
                raise Problem(403, "A valid beta invitation is required.")
        salt = uid()
        account = uid()
        result = db(
            """INSERT INTO accounts(id,email,display_name,password_hash)
            VALUES (:id,:email,:name,:secret) ON CONFLICT(email) DO NOTHING RETURNING id""",
            id=account,
            email=email,
            name=data.display_name.strip(),
            secret=salt + password_hash(password, salt),
        ).fetchone()
        if not result:
            raise Problem(409, "Account unavailable. Try signing in.")
    else:
        row = db("SELECT * FROM accounts WHERE email=:email", email=email).fetchone()
        stored = row["password_hash"] if row and len(row["password_hash"]) == 160 else "0" * 160
        if not secrets.compare_digest(password_hash(password, stored[:32]), stored[32:]) or not row:
            raise Problem(401, "Incorrect email or password.")
        account = row["id"]
    return session(db, account)


def session(db, account):
    if db(
        """SELECT 1 FROM restrictions WHERE owner=:id AND
          (expires IS NULL OR expires>:ts)""",
        id=account,
        ts=now(),
    ).fetchone():
        raise Problem(403, "This account is restricted.")
    token = secrets.token_urlsafe(32)
    db("DELETE FROM sessions WHERE expires<=:now", now=now())
    db(
        "INSERT INTO sessions VALUES (:digest,:account,:expires)",
        digest=digest(token),
        account=account,
        expires=now() + timedelta(days=7),
    )
    return token


VERIFIED = """CASE WHEN :identity_scope='local' THEN a.verified
 WHEN :identity_scope='manual' THEN a.verified AND a.verification_ref IS NOT NULL
 ELSE EXISTS(SELECT 1 FROM driver_checks dc WHERE dc.owner=a.id
 AND dc.scope=:identity_scope AND dc.state='approved') END AS verified"""


def profile(db, token):
    row = db(
        f"""SELECT a.id,a.display_name,{VERIFIED} FROM accounts a
        JOIN sessions s ON s.account_id=a.id WHERE s.digest=:digest AND s.expires>:now
        AND NOT EXISTS(SELECT 1 FROM restrictions x WHERE x.owner=a.id
          AND (x.expires IS NULL OR x.expires>:now))""",
        digest=digest(token),
        identity_scope=getattr(db, "identity_scope", "local"),
        now=now(),
    ).fetchone()
    if not row:
        raise Problem(401, "Please sign in.")
    return dict(row)


def logout(db, token):
    db("DELETE FROM sessions WHERE digest=:digest", digest=digest(token))


def verify_demo(db, user, demo):
    if not demo:
        raise Problem(503, "Identity verification is not configured.")
    db("UPDATE accounts SET verified=true WHERE id=:id", id=user["id"])
    return {"verified": True, "demo": True}
