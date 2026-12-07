-- PostgreSQL 17: an append-only event store for account streams.
-- The recorded run (research/verify/event-sourcing) loads this file as is.

-- One row per event. A stream is one account; version counts that stream's events from 1.
CREATE TABLE events (
  global_position bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  stream_id       text        NOT NULL,
  version         integer     NOT NULL CHECK (version > 0),
  event_type      text        NOT NULL,
  -- Payload shape of event_type. Readers upcast older shapes; stored rows never change.
  schema_version  smallint    NOT NULL,
  data            jsonb       NOT NULL,
  recorded_at     timestamptz NOT NULL DEFAULT now(),
  -- Two writers that both expect version n race for (stream_id, n + 1): one insert wins,
  -- the other fails with unique_violation (SQLSTATE 23505).
  UNIQUE (stream_id, version)
);

-- Events are facts: refuse UPDATE and DELETE. Corrections are new events.
CREATE FUNCTION refuse_event_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'events are append-only (% refused)', TG_OP
    USING ERRCODE = 'restrict_violation';
END;
$$;

CREATE TRIGGER events_append_only
  BEFORE UPDATE OR DELETE ON events
  FOR EACH ROW EXECUTE FUNCTION refuse_event_change();

-- Append events after checking the version the caller loaded (optimistic concurrency).
-- Returns the stream's new version.
CREATE FUNCTION append_events(
  p_stream   text,
  p_expected integer,
  p_types    text[],
  p_data     jsonb[],
  p_schema   smallint
) RETURNS integer
LANGUAGE plpgsql AS $$
DECLARE
  v_current integer;
BEGIN
  SELECT coalesce(max(version), 0) INTO v_current FROM events WHERE stream_id = p_stream;
  IF v_current <> p_expected THEN
    -- A writer that loaded an older version gets this error and must reload.
    RAISE EXCEPTION 'wrong expected version: % is at %, expected %',
      p_stream, v_current, p_expected
      USING ERRCODE = 'serialization_failure';
  END IF;
  INSERT INTO events (stream_id, version, event_type, schema_version, data)
  SELECT p_stream, p_expected + i, p_types[i], p_schema, p_data[i]
  FROM generate_subscripts(p_types, 1) AS i;
  RETURN p_expected + cardinality(p_types);
END;
$$;

-- A snapshot is a cache of the state folded up to a version. It can always be rebuilt from
-- the events, so dropping this table loses no information.
CREATE TABLE snapshots (
  stream_id text        NOT NULL,
  version   integer     NOT NULL,
  state     jsonb       NOT NULL,
  taken_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (stream_id, version)
);

-- Load: the latest snapshot, then only the events after it.
--   SELECT version, state FROM snapshots WHERE stream_id = $1 ORDER BY version DESC LIMIT 1;
--   SELECT version, event_type, schema_version, data
--     FROM events WHERE stream_id = $1 AND version > $2 ORDER BY version;
-- State as of a time (temporal query):
--   SELECT version, event_type, schema_version, data
--     FROM events WHERE stream_id = $1 AND recorded_at <= $2 ORDER BY version;
