-- Users by id: one statement per id, or every id in one statement. Both return the same rows.
-- by_ids takes the ids as one JSON array, so the statement text stays the same for any count:
-- https://www.sqlite.org/json1.html#jeach (json_each).
-- In a client/server database each statement is a round trip; SQLite runs in the application's
-- process, so a statement is a function call: https://www.sqlite.org/np1queryprob.html

CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL
);

-- name: by_id
SELECT id, name, email FROM users WHERE id = ?;

-- name: by_ids
SELECT id, name, email FROM users WHERE id IN (SELECT value FROM json_each(?)) ORDER BY id;
