-- MySQL 8.4 migration that states the algorithm for every ALTER TABLE. If MySQL can't run a
-- change that way it refuses with ERROR 1845 or 1846 and changes nothing, instead of quietly
-- falling back to a table copy that blocks writes.

-- Give up after 5 s if an open transaction holds the table's metadata lock, rather than make
-- every query on the table wait behind this ALTER (the default is 31536000 s).
SET SESSION lock_wait_timeout = 5;

-- Adding a nullable column only changes the data dictionary.
ALTER TABLE orders ADD COLUMN coupon_id INT NULL, ALGORITHM=INSTANT;

-- A secondary index is built in place, and reads and writes go on until the brief exclusive lock
-- at the end.
ALTER TABLE orders ADD INDEX idx_coupon (coupon_id), ALGORITHM=INPLACE, LOCK=NONE;

-- Changing a column's type rebuilds the table (ALGORITHM=COPY) and blocks writes for the whole
-- copy. On a large table, run it with gh-ost or pt-online-schema-change instead of here:
--   ALTER TABLE orders MODIFY amount BIGINT NOT NULL, ALGORITHM=COPY, LOCK=SHARED;

SET SESSION lock_wait_timeout = DEFAULT;
