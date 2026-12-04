-- PostgreSQL 17: place an order only at the price the customer saw.
-- At READ COMMITTED (the default) two SELECTs in one transaction can return different prices
-- if another transaction commits in between. The function reads the row once, with FOR UPDATE,
-- so the price it checks stays locked until the calling transaction commits.

CREATE TABLE IF NOT EXISTS products (
  id    integer PRIMARY KEY,
  price integer NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
  id         integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id integer NOT NULL REFERENCES products (id),
  price      integer NOT NULL
);

CREATE OR REPLACE FUNCTION checkout_at_shown_price(p_product_id integer, p_shown_price integer)
RETURNS integer
LANGUAGE plpgsql
AS $$
DECLARE
  v_price    integer;
  v_order_id integer;
BEGIN
  SELECT price INTO v_price FROM products WHERE id = p_product_id FOR UPDATE;
  IF v_price IS DISTINCT FROM p_shown_price THEN
    RAISE EXCEPTION 'price changed from % to %', p_shown_price, coalesce(v_price::text, 'no product')
      USING ERRCODE = 'P0001';
  END IF;
  INSERT INTO orders (product_id, price) VALUES (p_product_id, v_price) RETURNING id INTO v_order_id;
  RETURN v_order_id;
END;
$$;

-- Usage: SELECT checkout_at_shown_price(1, 100);
