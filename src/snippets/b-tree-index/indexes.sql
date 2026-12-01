-- B-tree indexes for an orders table, valid on PostgreSQL and MySQL (InnoDB).
-- Both engines build PRIMARY KEY and CREATE INDEX as B-trees. In InnoDB the primary key index
-- is the table itself (clustered index), and every secondary index entry carries the primary key.

CREATE TABLE orders (
  id          BIGINT       NOT NULL,
  customer_id INT          NOT NULL,
  created_at  TIMESTAMP    NOT NULL,
  amount      INT          NOT NULL,
  note        VARCHAR(100) NOT NULL,
  -- Short and increasing: new rows go to the rightmost leaf instead of splitting pages all over
  -- the tree, and InnoDB copies this key into every secondary index entry.
  PRIMARY KEY (id)
);

-- Equality column first, then the column used for ranges and ORDER BY. Serves:
--   WHERE customer_id = ?
--   WHERE customer_id = ? AND created_at >= ?
--   WHERE customer_id = ? ORDER BY created_at DESC LIMIT 10   (no sort step)
--   SELECT customer_id, created_at ... WHERE customer_id = ?  (index-only / covering)
-- Doesn't serve WHERE created_at >= ? alone: created_at isn't a leftmost prefix. MySQL 8.0.13+
-- can skip-scan it (one range scan per customer_id value) only when, among other conditions,
-- the query references index columns alone; PostgreSQL 17 can't (18 adds btree skip scan).
CREATE INDEX orders_customer_created ON orders (customer_id, created_at);
