-- PostgreSQL 18: a time-ordered primary key with the built-in uuidv7().
-- uuidv7() puts the Unix time in milliseconds in the first 48 bits and a sub-millisecond
-- fraction in the next 12, so ids made later in the same session sort after earlier ones.
CREATE TABLE events (
  id uuid PRIMARY KEY DEFAULT uuidv7(),
  payload text NOT NULL
);

INSERT INTO events (payload) VALUES ('signup'), ('login'), ('logout');

-- Sorting by id gives creation order, and the creation time can be read back from the id.
SELECT id, uuid_extract_timestamp(id) AS created_at, payload
FROM events
ORDER BY id;
