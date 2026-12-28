CREATE TABLE member_photos (
 owner TEXT PRIMARY KEY REFERENCES accounts(id), revision TEXT UNIQUE NOT NULL,
 image TEXT NOT NULL, fingerprint TEXT NOT NULL, state TEXT NOT NULL CHECK(state IN ('pending','approved','rejected')), created TIMESTAMPTZ NOT NULL
);
CREATE INDEX photo_match ON member_photos(fingerprint);
CREATE TABLE trusted_links (
 id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES accounts(id), recipient TEXT REFERENCES accounts(id),
 token_digest TEXT UNIQUE, expires TIMESTAMPTZ, accepted TIMESTAMPTZ, UNIQUE(owner,recipient)
);
CREATE INDEX trusted_recipient ON trusted_links(recipient);
CREATE TABLE shared_trips (
 link_id TEXT REFERENCES trusted_links(id) ON DELETE CASCADE, booking_id TEXT REFERENCES bookings(id), PRIMARY KEY(link_id,booking_id)
);
CREATE TABLE push_devices (
 session_id TEXT PRIMARY KEY REFERENCES sessions(digest) ON DELETE CASCADE, endpoint TEXT UNIQUE NOT NULL,
 cursor_time TIMESTAMPTZ NOT NULL, retry_at TIMESTAMPTZ NOT NULL, failures INTEGER NOT NULL DEFAULT 0
);
ALTER TABLE account_reviews ADD COLUMN evidence TEXT NOT NULL DEFAULT 'name_vehicle';
ALTER TABLE account_reviews ADD COLUMN reviewed_by TEXT REFERENCES accounts(id);
CREATE INDEX review_age ON account_reviews(created);
