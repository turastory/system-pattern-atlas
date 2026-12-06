-- Sharding inside PostgreSQL itself: a coordinator holds a hash-partitioned users table whose four
-- partitions are postgres_fdw foreign tables on four shard servers (sh-pg-0 .. sh-pg-3).
-- Each shard already has, in database fdw:
--   CREATE TABLE users (id bigint PRIMARY KEY, email text NOT NULL, name text NOT NULL);
-- PostgreSQL routes each inserted row to the partition whose remainder matches hash(id) mod 4.
-- It is the user's job that a foreign partition's rows fit its rule, and the coordinator cannot
-- enforce a primary key across foreign partitions, so each shard keeps its own.
-- The recorded sharding runs ran this file with psql on PostgreSQL 17.

CREATE EXTENSION postgres_fdw;

-- async_capable lets one Append scan the shards at the same time instead of one after another.
CREATE SERVER shard0 FOREIGN DATA WRAPPER postgres_fdw
  OPTIONS (host 'sh-pg-0', dbname 'fdw', async_capable 'true');
CREATE SERVER shard1 FOREIGN DATA WRAPPER postgres_fdw
  OPTIONS (host 'sh-pg-1', dbname 'fdw', async_capable 'true');
CREATE SERVER shard2 FOREIGN DATA WRAPPER postgres_fdw
  OPTIONS (host 'sh-pg-2', dbname 'fdw', async_capable 'true');
CREATE SERVER shard3 FOREIGN DATA WRAPPER postgres_fdw
  OPTIONS (host 'sh-pg-3', dbname 'fdw', async_capable 'true');
CREATE USER MAPPING FOR CURRENT_USER SERVER shard0 OPTIONS (user 'postgres');
CREATE USER MAPPING FOR CURRENT_USER SERVER shard1 OPTIONS (user 'postgres');
CREATE USER MAPPING FOR CURRENT_USER SERVER shard2 OPTIONS (user 'postgres');
CREATE USER MAPPING FOR CURRENT_USER SERVER shard3 OPTIONS (user 'postgres');

CREATE TABLE users (id bigint NOT NULL, email text NOT NULL, name text NOT NULL)
  PARTITION BY HASH (id);
CREATE FOREIGN TABLE users_0 PARTITION OF users FOR VALUES WITH (MODULUS 4, REMAINDER 0)
  SERVER shard0 OPTIONS (table_name 'users');
CREATE FOREIGN TABLE users_1 PARTITION OF users FOR VALUES WITH (MODULUS 4, REMAINDER 1)
  SERVER shard1 OPTIONS (table_name 'users');
CREATE FOREIGN TABLE users_2 PARTITION OF users FOR VALUES WITH (MODULUS 4, REMAINDER 2)
  SERVER shard2 OPTIONS (table_name 'users');
CREATE FOREIGN TABLE users_3 PARTITION OF users FOR VALUES WITH (MODULUS 4, REMAINDER 3)
  SERVER shard3 OPTIONS (table_name 'users');

INSERT INTO users
SELECT n, 'user' || n || '@example.com', 'user ' || n FROM generate_series(1, 10000) n;

-- Rows per shard, counted on each shard.
SELECT tableoid::regclass AS shard, count(*) FROM users GROUP BY 1 ORDER BY 1;

-- With the shard key, the planner keeps one partition: one shard answers.
EXPLAIN (COSTS OFF) SELECT * FROM users WHERE id = 42;

-- Without it, every shard is asked and an Append gathers the rows.
EXPLAIN (COSTS OFF) SELECT * FROM users WHERE email = 'user42@example.com';
SELECT id, email FROM users WHERE email = 'user42@example.com';
