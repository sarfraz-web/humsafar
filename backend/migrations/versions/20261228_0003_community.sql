CREATE TABLE profiles (
 owner TEXT PRIMARY KEY REFERENCES accounts(id), avatar TEXT NOT NULL DEFAULT 'leaf',
 bio TEXT NOT NULL DEFAULT '', email_verified BOOLEAN NOT NULL DEFAULT FALSE,
 phone_verified BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE TABLE challenges (
 owner TEXT NOT NULL REFERENCES accounts(id), purpose TEXT NOT NULL,
 digest TEXT NOT NULL, expires TIMESTAMPTZ NOT NULL, attempts INTEGER NOT NULL,
 PRIMARY KEY(owner,purpose)
);
CREATE TABLE vehicles (
 id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES accounts(id),
 model TEXT NOT NULL, color TEXT NOT NULL, luggage TEXT NOT NULL,
 UNIQUE(owner,model,color)
);
CREATE TABLE waypoints (
 ride_id TEXT NOT NULL REFERENCES rides(id), position INTEGER NOT NULL,
 city TEXT NOT NULL, point TEXT NOT NULL, arrival TIMESTAMPTZ NOT NULL,
 PRIMARY KEY(ride_id,position), UNIQUE(ride_id,city)
);
CREATE TABLE messages (
 id TEXT PRIMARY KEY, booking_id TEXT NOT NULL REFERENCES bookings(id),
 author TEXT NOT NULL REFERENCES accounts(id), body TEXT NOT NULL, created TIMESTAMPTZ NOT NULL
);
CREATE INDEX conversation ON messages(booking_id,created);
CREATE TABLE notices (
 id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES accounts(id),
 body TEXT NOT NULL, created TIMESTAMPTZ NOT NULL, seen BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE INDEX inbox ON notices(owner,created);
CREATE TABLE reviews (
 booking_id TEXT NOT NULL REFERENCES bookings(id), author TEXT NOT NULL REFERENCES accounts(id),
 subject TEXT NOT NULL REFERENCES accounts(id), score INTEGER NOT NULL CHECK(score BETWEEN 1 AND 5),
 PRIMARY KEY(booking_id,author)
);
CREATE TABLE blocks (
 owner TEXT NOT NULL REFERENCES accounts(id), subject TEXT NOT NULL REFERENCES accounts(id),
 PRIMARY KEY(owner,subject)
);
CREATE TABLE reports (
 id TEXT PRIMARY KEY, booking_id TEXT NOT NULL REFERENCES bookings(id),
 author TEXT NOT NULL REFERENCES accounts(id), subject TEXT NOT NULL REFERENCES accounts(id),
 reason TEXT NOT NULL, created TIMESTAMPTZ NOT NULL, resolved BOOLEAN NOT NULL DEFAULT FALSE,
 UNIQUE(booking_id,author)
);
CREATE TABLE moderators (owner TEXT PRIMARY KEY REFERENCES accounts(id));
CREATE TABLE settlements (
 booking_id TEXT PRIMARY KEY REFERENCES bookings(id), created TIMESTAMPTZ NOT NULL
);
