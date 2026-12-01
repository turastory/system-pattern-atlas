-- Idempotent consumer tables in PostgreSQL (checked on postgres:17.12,
-- research/verify/idempotent-consumer). processed_messages lives in the consumer's own database,
-- next to the data the messages change, so the id and the effect commit together.

CREATE TABLE processed_messages (
  consumer     text        NOT NULL,  -- each consumer (subscriber) keeps its own ids
  message_id   text        NOT NULL,  -- the producer's id, the same on every redelivery
  processed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (consumer, message_id)
);

-- The purge job reads by age.
CREATE INDEX processed_messages_processed_at ON processed_messages (processed_at);

-- The data the messages change.
CREATE TABLE accounts (
  id            text   PRIMARY KEY,
  balance_cents bigint NOT NULL DEFAULT 0,
  version       bigint NOT NULL DEFAULT 0  -- the last event applied, for setIfNewer
);

-- markProcessed: first statement of the transaction. 1 row: first time, apply the effect.
-- 0 rows: a duplicate, apply nothing. While another transaction holds an uncommitted row for
-- the same id, this waits for it to end.
INSERT INTO processed_messages (consumer, message_id)
VALUES ($1, $2)
ON CONFLICT (consumer, message_id) DO NOTHING;

-- credit: not idempotent by itself; only run it after markProcessed returned 1 row.
UPDATE accounts SET balance_cents = balance_cents + $2 WHERE id = $1;

-- setIfNewer: idempotent by itself. A repeat or an older event matches 0 rows.
UPDATE accounts SET balance_cents = $2, version = $3 WHERE id = $1 AND version < $3;

-- purge: run periodically with the retention ($1), longer than any redelivery can take.
DELETE FROM processed_messages WHERE processed_at < now() - $1::interval;
