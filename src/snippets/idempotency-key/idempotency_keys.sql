-- Idempotency keys in PostgreSQL (checked on postgres:17.12, research/verify/idempotency-key).
-- One row per (account, key). The row is locked while the first request runs and holds its
-- response afterwards. $n are the parameters the TypeScript and Go stores bind.

CREATE TABLE idempotency_keys (
  account_id      text        NOT NULL,
  key             text        NOT NULL CHECK (length(key) BETWEEN 1 AND 255),
  fingerprint     text        NOT NULL,  -- SHA-256 of method, path and body
  created_at      timestamptz NOT NULL DEFAULT now(),
  locked_at       timestamptz DEFAULT now(),
  response_status integer,
  response_body   text,
  PRIMARY KEY (account_id, key),         -- keys are scoped to the account that sent them
  -- Either running (locked, no response) or finished (response, no lock).
  CHECK ((locked_at IS NULL) = (response_status IS NOT NULL))
);

-- The purge job reads by age.
CREATE INDEX idempotency_keys_created_at ON idempotency_keys (created_at);

-- insert: claim a new key. 1 row means this request runs; 0 rows means the key exists. With a
-- concurrent INSERT of the same key still open, this waits for that transaction to end.
INSERT INTO idempotency_keys (account_id, key, fingerprint)
VALUES ($1, $2, $3)
ON CONFLICT (account_id, key) DO NOTHING;

-- get: the row of a key that already exists.
SELECT fingerprint, created_at, locked_at, response_status, response_body
  FROM idempotency_keys
 WHERE account_id = $1 AND key = $2;

-- takeOver: claim an expired key ($4 = retention), or a key with the same payload whose lock
-- is older than $5 (lock timeout). The conditions are checked again here, so only one of two
-- concurrent takeovers updates the row.
UPDATE idempotency_keys
   SET fingerprint = $3, created_at = now(), locked_at = now(),
       response_status = NULL, response_body = NULL
 WHERE account_id = $1 AND key = $2
   AND (created_at <= now() - $4::interval
        OR (fingerprint = $3 AND response_status IS NULL
            AND locked_at <= now() - $5::interval));

-- complete: store the response and release the lock.
UPDATE idempotency_keys
   SET locked_at = NULL, response_status = $3, response_body = $4
 WHERE account_id = $1 AND key = $2;

-- release: the request failed before applying anything; let a retry run again.
DELETE FROM idempotency_keys WHERE account_id = $1 AND key = $2 AND response_status IS NULL;

-- purge: run periodically; keys older than the retention ($1) are forgotten.
DELETE FROM idempotency_keys WHERE created_at <= now() - $1::interval;
