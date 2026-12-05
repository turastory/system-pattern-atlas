-- MySQL 8.4. Column order for:
--   WHERE customer_id = ? AND status = ? AND created_at >= ? ORDER BY created_at DESC LIMIT 10

CREATE TABLE orders (
  id          BIGINT       NOT NULL PRIMARY KEY,
  customer_id INT          NOT NULL,
  status      TINYINT      NOT NULL,
  created_at  DATETIME     NOT NULL,
  amount      INT          NOT NULL,
  note        VARCHAR(200) NOT NULL
);

-- Equality columns first, the range and sort column last. Entries are sorted by customer_id,
-- then status, then created_at, so one customer's orders in one status sit together in
-- created_at order: the range is one slice of the index, read in order without a sort.
CREATE INDEX orders_customer_status_created ON orders (customer_id, status, created_at);

-- key_len is the number of index bytes the lookup used: 4 (INT) + 1 (TINYINT) + 5 (DATETIME)
-- = 10 means all three columns bounded the range; 4 would mean customer_id alone.
-- Extra should not show "Using filesort".
EXPLAIN
SELECT * FROM orders
WHERE customer_id = 42 AND status = 2 AND created_at >= '2026-10-01 00:00:00'
ORDER BY created_at DESC
LIMIT 10;
