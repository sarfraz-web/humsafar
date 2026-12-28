CREATE TABLE driver_checks (
 owner TEXT NOT NULL REFERENCES accounts(id),
 scope TEXT NOT NULL,
 reference TEXT UNIQUE NOT NULL,
 state TEXT NOT NULL CHECK (state IN ('pending','review','approved','declined')),
 expires TIMESTAMPTZ NOT NULL,
 PRIMARY KEY(owner,scope)
);
