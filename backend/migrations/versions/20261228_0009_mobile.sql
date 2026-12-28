CREATE TABLE mobile_logins (
 mobile TEXT PRIMARY KEY, owner TEXT UNIQUE NOT NULL REFERENCES accounts(id),
 verified_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE mobile_codes (
 mobile TEXT PRIMARY KEY, ticket TEXT NOT NULL UNIQUE, purpose TEXT NOT NULL,
 subject TEXT NOT NULL, proof TEXT NOT NULL, remaining INTEGER NOT NULL,
 expires TIMESTAMPTZ NOT NULL, resend TIMESTAMPTZ NOT NULL
);
CREATE INDEX mobile_expiry ON mobile_codes(expires);
