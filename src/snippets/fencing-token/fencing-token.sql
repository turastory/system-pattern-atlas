-- Fencing tokens in PostgreSQL 17: the lock table hands out a token from a sequence with every
-- grant, and the protected table applies a write only when its token is not lower than the
-- highest token that has written the row.
--
-- Tokens only grow, but they have gaps: nextval runs before ON CONFLICT decides, so a refused
-- grant also uses up a number. Fencing needs order, not gapless numbers.

CREATE SEQUENCE fence_seq;

CREATE TABLE locks (
  name       text PRIMARY KEY,
  holder     text NOT NULL,
  token      bigint NOT NULL,
  expires_at timestamptz NOT NULL
);

CREATE TABLE documents (
  id    int PRIMARY KEY,
  body  text NOT NULL,
  fence bigint NOT NULL DEFAULT 0
);

-- Grants the lock for `lease` when it is free or its lease has ended. Returns the new token, or
-- NULL while another holder's lease is still running.
CREATE FUNCTION acquire_lock(lock_name text, who text, lease interval) RETURNS bigint
LANGUAGE sql AS $$
  INSERT INTO locks AS l (name, holder, token, expires_at)
  VALUES (lock_name, who, nextval('fence_seq'), clock_timestamp() + lease)
  ON CONFLICT (name) DO UPDATE
    SET holder = EXCLUDED.holder, token = EXCLUDED.token, expires_at = EXCLUDED.expires_at
    WHERE l.expires_at < clock_timestamp()
  RETURNING token;
$$;

-- Applies the write only when no higher token has written the row. Returns false for a stale
-- token: the caller's lock has been taken over and it must stop.
CREATE FUNCTION fenced_write(doc_id int, new_body text, write_token bigint) RETURNS boolean
LANGUAGE sql AS $$
  WITH applied AS (
    UPDATE documents
    SET body = new_body, fence = write_token
    WHERE id = doc_id AND fence <= write_token
    RETURNING 1
  )
  SELECT count(*) = 1 FROM applied;
$$;
