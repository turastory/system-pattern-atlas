-- Fenced write on PostgreSQL. A lock holder sends its fencing token with every write; the row
-- keeps the highest token that has written it, and a write with a lower token changes nothing.
--
--   CREATE TABLE documents (
--     id    int PRIMARY KEY,
--     body  text NOT NULL,
--     fence bigint NOT NULL DEFAULT 0
--   );
--
-- Run with psql variables, e.g. psql -v id=1 -v token=34 -v body='new text' -f fenced-write.sql
-- "UPDATE 1" means the write was applied; "UPDATE 0" means a holder with a higher token has
-- already written, so this holder's lock is stale and it must stop.
UPDATE documents
SET body = :'body', fence = :token
WHERE id = :id
  AND fence <= :token;
