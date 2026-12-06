-- Keyset pagination in PostgreSQL 17, next to LIMIT/OFFSET. The recorded runs on this page ran
-- this file with psql -v ON_ERROR_STOP=1 -f keyset.sql on a server with default settings.
CREATE TABLE events (
    id         bigint      PRIMARY KEY,
    created_at timestamptz NOT NULL,
    title      text        NOT NULL
);
-- Three events per second, so created_at alone does not give a unique order.
INSERT INTO events
SELECT n, timestamptz '2026-01-01 00:00:00+00' + (n / 3) * interval '1 second', 'event ' || n
  FROM generate_series(1, 100000) n;
-- The index has the sort columns in the sort order; a B-tree index can be scanned backward,
-- so it serves ORDER BY created_at DESC, id DESC as well.
CREATE INDEX events_created_id ON events (created_at, id);
VACUUM ANALYZE events;

-- Page 1, newest first. id breaks ties between events of the same second.
SELECT id, created_at, title FROM events ORDER BY created_at DESC, id DESC LIMIT 5;

-- OFFSET: the server reads the 50000 skipped rows and throws them away.
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, SUMMARY OFF)
SELECT id, created_at, title FROM events ORDER BY created_at DESC, id DESC LIMIT 5 OFFSET 50000;

-- Keyset: start after the last row shown (created_at and id of the fifth row of page 1).
SELECT id, created_at, title FROM events
 WHERE (created_at, id) < ('2026-01-01 09:15:32+00', 99996)
 ORDER BY created_at DESC, id DESC LIMIT 5;

-- The row comparison is the index condition; the scan reads only the 5 rows it returns.
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, SUMMARY OFF)
SELECT id, created_at, title FROM events
 WHERE (created_at, id) < ('2026-01-01 04:37:46+00', 49998)
 ORDER BY created_at DESC, id DESC LIMIT 5;
