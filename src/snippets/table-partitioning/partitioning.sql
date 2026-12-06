-- Monthly range partitions on PostgreSQL 17: pruning with a literal and with a parameter, a query
-- without the partition key, the primary key rule, and dropping a month as a whole partition.
-- The recorded table-partitioning runs ran this file with psql -v ON_ERROR_STOP=1.

-- One process per plan, so the plans below read the same on every run.
SET max_parallel_workers_per_gather = 0;

-- The partitioned table has no storage of its own. The primary key must include created_at,
-- because each partition's index only enforces uniqueness inside that partition.
CREATE TABLE events (
  id bigint NOT NULL,
  created_at timestamptz NOT NULL,
  device_id int NOT NULL,
  payload text NOT NULL,
  PRIMARY KEY (id, created_at)
) PARTITION BY RANGE (created_at);

-- Bounds are inclusive at the lower end and exclusive at the upper end.
CREATE TABLE events_2026_01 PARTITION OF events FOR VALUES FROM ('2026-01-01') TO ('2026-02-01');
CREATE TABLE events_2026_02 PARTITION OF events FOR VALUES FROM ('2026-02-01') TO ('2026-03-01');
CREATE TABLE events_2026_03 PARTITION OF events FOR VALUES FROM ('2026-03-01') TO ('2026-04-01');
CREATE TABLE events_2026_04 PARTITION OF events FOR VALUES FROM ('2026-04-01') TO ('2026-05-01');

-- An index on the partitioned table creates a matching index on every partition.
CREATE INDEX ON events (device_id);

-- One event a minute from January to April, routed to partitions by created_at.
INSERT INTO events
SELECT n, timestamptz '2026-01-01 00:00+00' + (n - 1) * interval '1 minute', n % 1000, 'event ' || n
FROM generate_series(1, 172800) n;
ANALYZE events;
SELECT tableoid::regclass AS partition, count(*) FROM events GROUP BY 1 ORDER BY 1;

-- Plan-time pruning: the planner keeps only March.
EXPLAIN (COSTS OFF)
SELECT count(*) FROM events WHERE created_at >= '2026-03-01' AND created_at < '2026-03-08';

-- A generic plan doesn't know $1, so pruning happens when execution starts: Subplans Removed.
PREPARE day_count(timestamptz) AS
  SELECT count(*) FROM events WHERE created_at >= $1 AND created_at < $1 + interval '1 day';
SET plan_cache_mode = force_generic_plan;
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, SUMMARY OFF) EXECUTE day_count('2026-03-10');
RESET plan_cache_mode;

-- Without a condition on created_at, every partition is read.
EXPLAIN (COSTS OFF) SELECT * FROM events WHERE device_id = 42;

-- A primary key without the partition key is refused.
\set ON_ERROR_STOP off
CREATE TABLE events_bad (id bigint PRIMARY KEY, created_at timestamptz NOT NULL)
  PARTITION BY RANGE (created_at);
\set ON_ERROR_STOP on

-- Retention: drop January as a whole partition instead of deleting its rows.
-- CONCURRENTLY takes a weaker lock on events and cannot run inside a transaction block.
ALTER TABLE events DETACH PARTITION events_2026_01 CONCURRENTLY;
DROP TABLE events_2026_01;
SELECT count(*) FROM events;
