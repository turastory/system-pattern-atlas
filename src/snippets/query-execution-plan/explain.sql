-- Reading execution plans in PostgreSQL 17: EXPLAIN, EXPLAIN ANALYZE, scan types, selectivity
-- and statistics. The recorded runs on this page ran this file with
-- psql -v ON_ERROR_STOP=1 -f explain.sql on a server with default settings.
CREATE TABLE orders (
    id          bigint  PRIMARY KEY,
    customer_id integer NOT NULL,
    status      text    NOT NULL,
    amount      integer NOT NULL
);
-- 1000 customers with 100 orders each; the newest 100 orders are still pending.
INSERT INTO orders
SELECT n, n % 1000 + 1, CASE WHEN n > 99900 THEN 'pending' ELSE 'shipped' END, n % 500
  FROM generate_series(1, 100000) n;
ANALYZE orders;

-- EXPLAIN only plans: node types and the planner's row estimates, nothing is executed.
EXPLAIN (COSTS OFF) SELECT * FROM orders WHERE customer_id = 42;

-- EXPLAIN ANALYZE runs the query and adds actual rows, loops and buffers to every node.
-- Without an index on customer_id the scan reads every row and its filter drops most of them.
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF, TIMING OFF, SUMMARY OFF)
SELECT * FROM orders WHERE customer_id = 42;

CREATE INDEX orders_customer ON orders (customer_id);
CREATE INDEX orders_status ON orders (status);
VACUUM ANALYZE orders;

-- With the index the same query reads about 100 rows; reading only indexed columns of a
-- vacuumed table needs no table access at all (Index Only Scan, Heap Fetches: 0).
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, SUMMARY OFF)
SELECT customer_id FROM orders WHERE customer_id = 42;

-- Same query shape, different plan: the estimate for each value decides.
EXPLAIN (COSTS OFF) SELECT id, amount FROM orders WHERE status = 'pending';
EXPLAIN (COSTS OFF) SELECT id, amount FROM orders WHERE status = 'shipped';

-- The estimates come from statistics that ANALYZE collected.
SELECT reltuples::bigint AS reltuples FROM pg_class WHERE relname = 'orders';
SELECT n_distinct FROM pg_stats WHERE tablename = 'orders' AND attname = 'customer_id';

-- EXPLAIN ANALYZE executes data-modifying statements too: roll them back.
BEGIN;
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, SUMMARY OFF) DELETE FROM orders WHERE customer_id = 42;
SELECT count(*) AS left_in_transaction FROM orders WHERE customer_id = 42;
ROLLBACK;
SELECT count(*) AS after_rollback FROM orders WHERE customer_id = 42;
