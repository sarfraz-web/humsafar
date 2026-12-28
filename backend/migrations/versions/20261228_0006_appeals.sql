ALTER TABLE reports ADD COLUMN reviewer TEXT REFERENCES accounts(id);
ALTER TABLE reports ADD COLUMN appeal TEXT;
ALTER TABLE reports ADD COLUMN decision TEXT;
ALTER TABLE reports ADD COLUMN escalated BOOLEAN NOT NULL DEFAULT FALSE;
CREATE TABLE account_reviews (
 first_id TEXT REFERENCES accounts(id), second_id TEXT REFERENCES accounts(id),
 actor TEXT NOT NULL REFERENCES accounts(id), decision TEXT NOT NULL, created TIMESTAMPTZ NOT NULL,
 PRIMARY KEY(first_id, second_id), CHECK(first_id < second_id)
);
