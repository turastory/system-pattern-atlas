-- Orders by customer. Both SELECTs return the same rows. The unary + in the second is a no-op
-- for the result but stops the term from constraining an index, so SQLite reads every row:
-- https://www.sqlite.org/optoverview.html (8.1, Disqualifying WHERE Clause Terms using Unary-"+").
-- See the plans with EXPLAIN QUERY PLAN: https://www.sqlite.org/eqp.html

CREATE TABLE orders (
  id INTEGER PRIMARY KEY,
  customer_id INTEGER NOT NULL,
  total_cents INTEGER NOT NULL
);

CREATE INDEX orders_customer ON orders (customer_id);

-- name: by_customer
SELECT id, total_cents FROM orders WHERE customer_id = ?;

-- name: by_customer_plus
SELECT id, total_cents FROM orders WHERE +customer_id = ?;
