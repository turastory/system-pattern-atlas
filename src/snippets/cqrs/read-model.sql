-- PostgreSQL 17: a read model for orders, fed by the write side's events.
-- The recorded run (research/verify/cqrs) loads this file as is.

-- Write side: the command handler inserts orders and order_lines and, in the same
-- transaction, one OrderPlaced event. The event carries what the read side needs
-- (product names and prices at the time of the order), so projections never join
-- the write tables.
CREATE TABLE order_events (
  position    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id    bigint      NOT NULL,
  event_type  text        NOT NULL,
  data        jsonb       NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now()
);

-- Read side: one row per order, shaped like the "my orders" page.
CREATE TABLE order_summary (
  order_id      bigint      PRIMARY KEY,
  customer_id   bigint      NOT NULL,
  placed_at     timestamptz NOT NULL,
  item_count    integer     NOT NULL,
  total         bigint      NOT NULL,
  product_names text        NOT NULL
);
CREATE INDEX order_summary_by_customer ON order_summary (customer_id, placed_at DESC);

-- Read side: revenue per product and day, shaped like the sales dashboard.
CREATE TABLE product_sales_daily (
  product_id   bigint NOT NULL,
  day          date   NOT NULL,
  product_name text   NOT NULL,
  quantity     bigint NOT NULL,
  revenue      bigint NOT NULL,
  PRIMARY KEY (day, product_id)
);

-- How far the projection has read. It moves in the same transaction as the read rows,
-- so a crash never applies a batch twice or skips one.
CREATE TABLE projection_checkpoint (
  name     text   PRIMARY KEY,
  position bigint NOT NULL
);
INSERT INTO projection_checkpoint VALUES ('orders', 0);

-- Apply up to p_batch events after the checkpoint and return the new checkpoint.
-- Assumes events become visible in position order (one writer at a time). With several
-- concurrent writers a smaller position can commit after a larger one and be skipped.
CREATE FUNCTION project_orders(p_batch integer) RETURNS bigint
LANGUAGE plpgsql AS $$
DECLARE
  v_from bigint;
  v_to   bigint;
BEGIN
  SELECT position INTO v_from FROM projection_checkpoint WHERE name = 'orders' FOR UPDATE;

  WITH batch AS (
    SELECT * FROM order_events WHERE position > v_from ORDER BY position LIMIT p_batch
  ), line AS (
    SELECT b.order_id, b.data, l
    FROM batch b, jsonb_array_elements(b.data -> 'lines') AS l
    WHERE b.event_type = 'OrderPlaced'
  ), summary AS (
    INSERT INTO order_summary
    SELECT order_id,
           (data ->> 'customer_id')::bigint,
           (data ->> 'placed_at')::timestamptz,
           sum((l ->> 'quantity')::integer),
           sum((l ->> 'quantity')::bigint * (l ->> 'unit_price')::bigint),
           string_agg(l ->> 'product_name', ', ' ORDER BY l ->> 'product_name')
    FROM line
    GROUP BY order_id, data
    ON CONFLICT (order_id) DO NOTHING
  ), sales AS (
    INSERT INTO product_sales_daily AS s
    SELECT (l ->> 'product_id')::bigint,
           ((data ->> 'placed_at')::timestamptz AT TIME ZONE 'UTC')::date,
           min(l ->> 'product_name'),
           sum((l ->> 'quantity')::bigint),
           sum((l ->> 'quantity')::bigint * (l ->> 'unit_price')::bigint)
    FROM line
    GROUP BY 1, 2
    ON CONFLICT (day, product_id) DO UPDATE
      SET quantity = s.quantity + excluded.quantity,
          revenue  = s.revenue + excluded.revenue
  )
  SELECT coalesce(max(position), v_from) INTO v_to FROM batch;

  UPDATE projection_checkpoint SET position = v_to WHERE name = 'orders';
  RETURN v_to;
END;
$$;

-- Rebuild: empty the read tables, reset the checkpoint, then call project_orders until it
-- stops moving.
--   BEGIN;
--   TRUNCATE order_summary, product_sales_daily;
--   UPDATE projection_checkpoint SET position = 0 WHERE name = 'orders';
--   COMMIT;
--   SELECT project_orders(5000);  -- repeat until the returned position stops changing

-- Read your own write: the command returns its event's position; the query waits until
--   SELECT position >= $1 FROM projection_checkpoint WHERE name = 'orders';
