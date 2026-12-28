CREATE TABLE invitations (
 digest TEXT PRIMARY KEY, expires TIMESTAMPTZ NOT NULL
);
CREATE TABLE accounts (
 id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, display_name TEXT NOT NULL,
 password_hash TEXT NOT NULL, verified BOOLEAN NOT NULL DEFAULT FALSE, verification_ref TEXT UNIQUE
);
CREATE TABLE sessions (
 digest TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES accounts(id),
 expires TIMESTAMPTZ NOT NULL
);
CREATE INDEX session_expiry ON sessions(expires);
CREATE TABLE rides (
 id TEXT PRIMARY KEY, driver_id TEXT NOT NULL REFERENCES accounts(id),
 origin TEXT NOT NULL, destination TEXT NOT NULL CHECK(origin <> destination),
 pickup TEXT NOT NULL, dropoff TEXT NOT NULL,
 departure TIMESTAMPTZ NOT NULL, arrival TIMESTAMPTZ NOT NULL CHECK(arrival > departure),
 model TEXT NOT NULL, color TEXT NOT NULL, luggage TEXT NOT NULL, note TEXT NOT NULL,
 capacity INTEGER NOT NULL CHECK(capacity BETWEEN 1 AND 4),
 price INTEGER NOT NULL CHECK(price BETWEEN 100 AND 1000000),
 currency TEXT NOT NULL CHECK(currency='INR'),
 cancelled BOOLEAN NOT NULL DEFAULT FALSE,
 UNIQUE(driver_id,departure)
);
CREATE INDEX discovery ON rides(departure,origin,destination);
CREATE TABLE bookings (
 id TEXT PRIMARY KEY, rider TEXT NOT NULL REFERENCES accounts(id),
 ride_id TEXT NOT NULL REFERENCES rides(id), seats INTEGER NOT NULL CHECK(seats BETWEEN 1 AND 4),
 amount INTEGER NOT NULL CHECK(amount > 0), currency TEXT NOT NULL CHECK(currency='INR'),
 state TEXT NOT NULL CHECK(state IN ('held','confirmed','cancelled','refund_pending','refunded')),
 expires TIMESTAMPTZ NOT NULL, request_key TEXT NOT NULL, order_id TEXT UNIQUE,
 UNIQUE(rider,request_key)
);
CREATE INDEX inventory ON bookings(ride_id,state,expires);
CREATE TABLE captures (
 payment_id TEXT PRIMARY KEY, booking_id TEXT NOT NULL REFERENCES bookings(id),
 review BOOLEAN NOT NULL
);
