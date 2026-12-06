-- PostgreSQL 17: changing a table that is in use, one statement per lock.
-- Run with psql in autocommit mode (CREATE INDEX CONCURRENTLY cannot run in a transaction block).
-- pg_relation_filenode changes when PostgreSQL rewrites the table into a new file.

CREATE TABLE orders (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id int NOT NULL,
  amount int NOT NULL
);
INSERT INTO orders (customer_id, amount) SELECT n % 1000, n FROM generate_series(1, 100000) n;
SELECT pg_relation_filenode('orders') AS file_before \gset

-- Each DDL below waits at most 2 s for its lock, then fails instead of holding up the queries
-- queued behind it. Retry later; do not set this in postgresql.conf.
SET lock_timeout = '2s';

-- 1. A constant default is stored in the catalog: no rewrite.
ALTER TABLE orders ADD COLUMN status text NOT NULL DEFAULT 'new';

-- 2. A volatile default would rewrite every row. Add the column empty, then give new rows the
--    default.
ALTER TABLE orders ADD COLUMN token uuid;
ALTER TABLE orders ALTER COLUMN token SET DEFAULT gen_random_uuid();
SELECT pg_relation_filenode('orders') = :file_before AS same_file_after_add_column;

-- 3. A plain CREATE INDEX blocks writes until it ends. CONCURRENTLY lets writes go on.
CREATE INDEX CONCURRENTLY orders_customer_id_idx ON orders (customer_id);

-- 4. NOT NULL on an existing column. Fill it (in batches on a big table), add the check as
--    NOT VALID (no scan), VALIDATE it under SHARE UPDATE EXCLUSIVE, then SET NOT NULL uses the
--    valid check instead of scanning under ACCESS EXCLUSIVE.
UPDATE orders SET token = gen_random_uuid() WHERE token IS NULL;
ALTER TABLE orders ADD CONSTRAINT orders_token_not_null CHECK (token IS NOT NULL) NOT VALID;
ALTER TABLE orders VALIDATE CONSTRAINT orders_token_not_null;
ALTER TABLE orders ALTER COLUMN token SET NOT NULL;
ALTER TABLE orders DROP CONSTRAINT orders_token_not_null;

-- 5. A type change rewrites the table and its indexes under ACCESS EXCLUSIVE: plan it like a
--    copy of the table (or as a new column with expand and contract).
SELECT pg_relation_filenode('orders') AS file_before_type \gset
ALTER TABLE orders ALTER COLUMN amount TYPE bigint;
SELECT pg_relation_filenode('orders') = :file_before_type AS same_file_after_type_change;

SELECT count(*) AS rows, count(*) FILTER (WHERE status = 'new') AS status_new,
       count(token) AS tokens
FROM orders;
