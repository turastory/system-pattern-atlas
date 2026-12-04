-- The hotel service's side of a trip booking workflow (PostgreSQL 17).
-- book_room is the step, cancel_room its compensation. Both are safe to repeat, in any order:
-- the workflow retries them with the same trip_id until they succeed.

CREATE TABLE hotel_bookings (
  trip_id text PRIMARY KEY,
  status  text NOT NULL CHECK (status IN ('BOOKED', 'CANCELLED')),
  -- NULL when the cancellation arrived before any booking.
  price   integer CHECK (price > 0)
);

CREATE TABLE hotel_refunds (
  -- One refund per booking, however often the cancellation is retried.
  trip_id text PRIMARY KEY REFERENCES hotel_bookings,
  amount  integer NOT NULL CHECK (amount >= 0)
);

-- The step. A repeat changes nothing. After a cancellation the row stays CANCELLED, so a booking
-- request that arrives late (it timed out at the workflow, which compensated) books nothing.
CREATE FUNCTION book_room(p_trip_id text, p_price integer) RETURNS text
LANGUAGE sql AS $$
  INSERT INTO hotel_bookings (trip_id, status, price)
  VALUES (p_trip_id, 'BOOKED', p_price)
  ON CONFLICT (trip_id) DO NOTHING;
  SELECT status FROM hotel_bookings WHERE trip_id = p_trip_id;
$$;

-- The compensation: cancel and refund the price minus a 10% fee. Nothing is deleted: the
-- booking and the refund stay on record. A repeat finds the row CANCELLED and refunds nothing.
-- With no booking yet it records the cancellation and refunds nothing.
CREATE FUNCTION cancel_room(p_trip_id text) RETURNS text
LANGUAGE sql AS $$
  WITH cancelled AS (
    INSERT INTO hotel_bookings AS b (trip_id, status)
    VALUES (p_trip_id, 'CANCELLED')
    ON CONFLICT (trip_id) DO UPDATE SET status = 'CANCELLED' WHERE b.status = 'BOOKED'
    RETURNING b.trip_id, b.price
  )
  INSERT INTO hotel_refunds (trip_id, amount)
  SELECT trip_id, price - price / 10 FROM cancelled WHERE price IS NOT NULL
  ON CONFLICT (trip_id) DO NOTHING;
  SELECT status FROM hotel_bookings WHERE trip_id = p_trip_id;
$$;
