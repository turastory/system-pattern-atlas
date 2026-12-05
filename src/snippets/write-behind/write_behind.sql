-- Write-behind on PostgreSQL 17: the table and the flush.
-- research/verify/write-behind/run.mjs ran this upsert against postgres:17.12.
-- version grows per key; a repeated or late batch never overwrites a newer row.

CREATE TABLE items (id text PRIMARY KEY, value text NOT NULL, version bigint NOT NULL);

-- One flush: every coalesced key in one statement and one transaction.
-- $1 keys, $2 values, $3 versions, as arrays of the same length.
INSERT INTO items (id, value, version) SELECT * FROM unnest($1::text[], $2::text[], $3::bigint[]) ON CONFLICT (id) DO UPDATE SET value = EXCLUDED.value, version = EXCLUDED.version WHERE items.version < EXCLUDED.version;
