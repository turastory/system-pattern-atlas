-- Last-write-wins register in PostgreSQL. The writer stamps each write with its own clock
-- (:ts, Unix ms), and the newer stamp wins. psql variables: :'key', :'value', :ts, :'writer'.
CREATE TABLE IF NOT EXISTS register (
  key text PRIMARY KEY,
  value text NOT NULL,
  written_at_ms bigint NOT NULL,
  writer text NOT NULL
);

-- A write whose stamp is not newer than the stored one changes nothing (INSERT 0 0).
-- Ties go to the larger writer id so every replica picks the same value.
INSERT INTO register AS r (key, value, written_at_ms, writer)
VALUES (:'key', :'value', :ts, :'writer')
ON CONFLICT (key) DO UPDATE
SET value = EXCLUDED.value, written_at_ms = EXCLUDED.written_at_ms, writer = EXCLUDED.writer
WHERE (EXCLUDED.written_at_ms, EXCLUDED.writer) > (r.written_at_ms, r.writer);
