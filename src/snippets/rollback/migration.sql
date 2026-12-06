-- The v2 migration of the orders table in dbmate's format: an up section, then a down section.
-- Each section runs in one transaction. The recorded rollback runs ran both sections on
-- PostgreSQL 17.12 with psql --single-transaction -v ON_ERROR_STOP=1.
--
-- The down section looks like an undo but is not one:
-- - legacy_total comes back as an empty column; the values the up section dropped are gone.
-- - Once v2 has stored an on_hold order, the old CHECK constraint fails on that row, and the
--   whole down section is rolled back.

-- migrate:up
ALTER TABLE orders DROP CONSTRAINT orders_status_check;
ALTER TABLE orders ADD CONSTRAINT orders_status_check
  CHECK (status IN ('pending', 'paid', 'shipped', 'on_hold'));
ALTER TABLE orders DROP COLUMN legacy_total;

-- migrate:down
ALTER TABLE orders ADD COLUMN legacy_total numeric(12, 2);
ALTER TABLE orders DROP CONSTRAINT orders_status_check;
ALTER TABLE orders ADD CONSTRAINT orders_status_check
  CHECK (status IN ('pending', 'paid', 'shipped'));
