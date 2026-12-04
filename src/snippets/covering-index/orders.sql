-- PostgreSQL 17. A covering index for: SELECT customer_id, amount FROM orders WHERE customer_id = ?

CREATE TABLE orders (
  id          bigint      PRIMARY KEY,
  customer_id int         NOT NULL,
  created_at  timestamptz NOT NULL,
  amount      int         NOT NULL,
  note        text        NOT NULL
);

-- customer_id is the search key. amount is stored in the leaf entries only (INCLUDE, since
-- PostgreSQL 11): it can't narrow the search, but the query needs nothing else from the table.
CREATE INDEX orders_customer_amount ON orders (customer_id) INCLUDE (amount);

-- An Index Only Scan skips the heap only for pages the visibility map marks all-visible.
-- VACUUM sets those bits; any change to a page clears its bit. Look for "Heap Fetches: 0".
VACUUM orders;

EXPLAIN (ANALYZE, BUFFERS)
SELECT customer_id, amount FROM orders WHERE customer_id = 42;
