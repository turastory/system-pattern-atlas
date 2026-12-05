-- Write-through on PostgreSQL 17: the table, the write and the read on a cache miss.
-- research/verify/write-through/run.mjs ran these statements against postgres:17.12.
-- The app runs the upsert first and SETs the cache only after it returns (writeThrough.ts).

CREATE TABLE items (id text PRIMARY KEY, value text NOT NULL);

-- The write. $1 is the key, $2 the new value.
INSERT INTO items (id, value) VALUES ($1, $2) ON CONFLICT (id) DO UPDATE SET value = EXCLUDED.value;

-- The read on a cache miss; the app puts the result back in the cache with the same TTL.
SELECT value FROM items WHERE id = $1;
