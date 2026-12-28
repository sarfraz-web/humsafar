import secrets
from datetime import timedelta
from typing import Literal

from pydantic import Field, SecretStr

from app.market import verification
from app.market.accounts import Problem, digest, password_hash, uid
from app.market.contracts import Input, Label, now


class Profile(Input):
    discoverable: bool = False
    display_name: str = Field(min_length=1, max_length=60)
    avatar: Literal["leaf", "mountain", "sun", "car"]
    bio: str = Field(default="", max_length=200)


class Vehicle(Input):
    model: Label
    color: Label
    luggage: Label


class Challenge(Input):
    purpose: Literal["email", "phone", "reset"]
    email: str | None = Field(default=None, max_length=254)
    code: str | None = Field(default=None, pattern=r"^\d{6}$")
    password: SecretStr | None = Field(default=None, min_length=8, max_length=128)


def update(db, user, data):
    db(
        "UPDATE accounts SET display_name=:name WHERE id=:owner",
        name=data.display_name,
        owner=user["id"],
    )
    db(
        """INSERT INTO profiles(owner,avatar,bio,discoverable) VALUES(:owner,:avatar,:bio,:public)
        ON CONFLICT(owner) DO UPDATE SET avatar=:avatar,bio=:bio,discoverable=:public""",
        public=data.discoverable,
        owner=user["id"],
        avatar=data.avatar,
        bio=data.bio,
    )
    return {"saved": True}


def settings(db, user, config):
    owner = user["id"]
    row = db(
        """SELECT discoverable,avatar,bio,email_verified,phone_verified FROM profiles
              WHERE owner=:owner""",
        owner=owner,
    ).fetchone()
    vehicles = db(
        "SELECT id,model,color,luggage FROM vehicles WHERE owner=:o ORDER BY model", o=owner
    )
    binding = db("SELECT mobile FROM mobile_logins WHERE owner=:o", o=owner).fetchone()
    linked = bool(
        binding and (config.app_environment != "production" or binding["mobile"].startswith("+91"))
    )
    delivery = verification.routes(config, owner)

    def status(purpose):
        if delivery[purpose] == "local":
            return bool(row and row[purpose + "_verified"])
        return verification.verified(db, config, owner, purpose)

    return {
        "delivery": delivery,
        "discoverable": bool(row and row["discoverable"]),
        "payment_mode": config.payment_mode,
        "avatar": row["avatar"] if row else "leaf",
        "bio": row["bio"] if row else "",
        "email_verified": status("email"),
        "mobile_linked": linked,
        "phone_verified": linked or status("phone"),
        "vehicles": [dict(v) for v in vehicles],
        "moderator": bool(db("SELECT owner FROM moderators WHERE owner=:o", o=owner).fetchone()),
    }


def vehicle(db, user, data):
    db(
        """INSERT INTO vehicles VALUES(:id,:owner,:model,:color,:luggage)
        ON CONFLICT(owner,model,color) DO UPDATE SET luggage=:luggage""",
        id=uid(),
        owner=user["id"],
        **data.model_dump(),
    )
    return {"saved": True}


def remove(db, user, vehicle_id):
    db("DELETE FROM vehicles WHERE id=:id AND owner=:owner", id=vehicle_id, owner=user["id"])
    return {"removed": True}


def remember_device(db, owner):
    token = uid()
    db(
        """INSERT INTO challenges VALUES(:owner,'device',:token,:expires,1)
          ON CONFLICT(owner,purpose) DO UPDATE SET digest=:token,expires=:expires""",
        owner=owner,
        token=digest(token),
        expires=now() + timedelta(days=7),
    )
    return token


def challenge(db, user, data, demo, device, config):
    # External test recipients are selected on the server, never by the client.
    if not demo:
        raise Problem(503, "Delivery provider unavailable.")
    purpose = data.purpose
    if purpose == "reset":
        email = (data.email or "").casefold()
        if not email.endswith(("@example.test", "@example.com")):
            raise Problem(422, "Enter a synthetic email address.")
        row = db(
            """SELECT a.id FROM accounts a JOIN challenges c ON c.owner=a.id
            WHERE a.email=:email AND c.purpose='device' AND c.digest=:token AND c.expires>:ts
            AND NOT EXISTS(SELECT 1 FROM moderators WHERE owner=a.id)""",
            email=email,
            token=digest(device),
            ts=now(),
        ).fetchone()
        if not row:
            raise Problem(403, "Use your last signed-in browser for demo password recovery.")
        owner = row["id"]
    else:
        owner = user["id"]
    if purpose == "reset" and data.code and not data.password:
        raise Problem(422, "Enter a new password.")
    if config.verification_mode == "twilio":
        result = verification.verify(db, config, owner, data)
        if purpose != "reset" or not result.get("verified"):
            return result
        return reset_password(db, owner, data.password)
    return local_code(db, owner, data)


def local_code(db, owner, data):
    purpose = data.purpose
    keys = {"o": owner, "p": purpose}
    if not data.code:
        if db(
            """SELECT 1 FROM challenges WHERE owner=:o AND purpose=:p AND expires>:cutoff""",
            **keys,
            cutoff=now() + timedelta(seconds=270),
        ).fetchone():
            raise Problem(429, "Wait 30 seconds before requesting a new code.")
        code = f"{secrets.randbelow(1000000):06d}"
        db(
            """INSERT INTO challenges VALUES(:o,:p,:digest,:expires,5)
            ON CONFLICT(owner,purpose) DO UPDATE SET digest=:digest,expires=:expires,attempts=5""",
            **keys,
            digest=digest(code),
            expires=now() + timedelta(minutes=5),
        )
        return {"demo_code": code}
    row = db(
        """UPDATE challenges SET attempts=attempts-1 WHERE owner=:o AND purpose=:p
              AND expires>:now AND attempts>0 RETURNING digest""",
        **keys,
        now=now(),
    ).fetchone()
    if not row or not secrets.compare_digest(row["digest"], digest(data.code)):
        return {"verified": False}
    db("DELETE FROM challenges WHERE owner=:o AND purpose=:p", **keys)
    if purpose == "reset":
        return reset_password(db, owner, data.password)
    else:
        field = "email_verified" if purpose == "email" else "phone_verified"
        db(
            f"""INSERT INTO profiles(owner,{field}) VALUES(:o,true)
            ON CONFLICT(owner) DO UPDATE SET {field}=true""",
            o=owner,
        )
    return {"verified": True}


def reset_password(db, owner, password):
    salt = uid()
    db(
        "UPDATE accounts SET password_hash=:pw WHERE id=:o",
        o=owner,
        pw=salt + password_hash(password.get_secret_value(), salt),
    )
    db("DELETE FROM sessions WHERE account_id=:o", o=owner)
    db(
        """DELETE FROM challenges WHERE owner=:o AND purpose IN
        ('device','reset','email','phone','twilio:sms','twilio:email')""",
        o=owner,
    )
    return {"verified": True}
