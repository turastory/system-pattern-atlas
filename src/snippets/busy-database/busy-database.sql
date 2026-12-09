-- Orders with customers and line items, and three ways to answer one request: the 20 most
-- valuable orders of a territory as a JSON document, after the Azure Busy Database example.
-- Every way returns the same document to the caller (orders.test.ts checks it byte for byte).
--   top_orders_document: the database formats currency, builds names and assembles the JSON.
--   top_orders_rows: the database picks the top 20 and joins; orders.ts formats the rows.
--   territory_rows: the database returns every order of the territory; orders.ts sorts, picks
--     and formats (the opposite mistake, Extraneous Fetching).
-- Needs SQLite 3.44 or later (ORDER BY inside json_group_array). Money is in integer cents.

CREATE TABLE customers (
  id INTEGER PRIMARY KEY,
  account_number TEXT NOT NULL,
  title TEXT NOT NULL,
  first_name TEXT NOT NULL,
  middle_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  suffix TEXT NOT NULL
);

CREATE TABLE orders (
  id INTEGER PRIMARY KEY,
  territory INTEGER NOT NULL,
  customer_id INTEGER NOT NULL REFERENCES customers (id),
  status INTEGER NOT NULL,
  order_date TEXT NOT NULL,
  due_date TEXT NOT NULL,
  ship_date TEXT NOT NULL,
  subtotal_cents INTEGER NOT NULL,
  tax_cents INTEGER NOT NULL,
  total_cents INTEGER NOT NULL
);

CREATE INDEX orders_territory_total ON orders (territory, total_cents DESC, id);

CREATE TABLE line_items (
  id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders (id),
  product_id INTEGER NOT NULL,
  quantity INTEGER NOT NULL,
  unit_price_cents INTEGER NOT NULL,
  line_total_cents INTEGER NOT NULL
);

CREATE INDEX line_items_order ON line_items (order_id, id);

-- name: top_orders_document
SELECT json_group_array(
  json_object(
    'orderNumber', printf('SO%06d', o.id),
    'status', o.status,
    'shipDate', o.ship_date,
    'orderDateYear', CAST(strftime('%Y', o.order_date) AS INTEGER),
    'orderDateMonth', CAST(strftime('%m', o.order_date) AS INTEGER),
    'dueDate', o.due_date,
    'subTotal', '$' || printf('%,d.%02d', o.subtotal_cents / 100, o.subtotal_cents % 100),
    'taxAmt', '$' || printf('%,d.%02d', o.tax_cents / 100, o.tax_cents % 100),
    'totalDue', '$' || printf('%,d.%02d', o.total_cents / 100, o.total_cents % 100),
    'reviewRequired', CASE WHEN o.total_cents > 500000 THEN 'Y' ELSE 'N' END,
    'customer', json((
      SELECT json_object(
        'accountNumber', c.account_number,
        'fullName', upper(trim(replace(
          c.title || ' ' || c.first_name || ' ' || c.middle_name || ' ' || c.last_name || ' ' || c.suffix,
          '  ', ' ')))
      )
      FROM customers c WHERE c.id = o.customer_id
    )),
    'lineItems', json((
      SELECT json_group_array(
        json_object(
          'quantity', li.quantity,
          'unitPrice', '$' || printf('%,d.%02d', li.unit_price_cents / 100, li.unit_price_cents % 100),
          'lineTotal', '$' || printf('%,d.%02d', li.line_total_cents / 100, li.line_total_cents % 100),
          'productId', li.product_id,
          'inventoryCheckRequired',
            CASE WHEN li.product_id BETWEEN 710 AND 720 AND li.quantity >= 5 THEN 'Y' ELSE 'N' END
        ) ORDER BY li.id
      )
      FROM line_items li WHERE li.order_id = o.id
    ))
  ) ORDER BY o.total_cents DESC, o.id
) AS document
FROM (
  SELECT * FROM orders WHERE territory = ?1 ORDER BY total_cents DESC, id LIMIT ?2
) o;

-- name: top_orders_rows
SELECT
  o.id AS order_id, o.status, o.order_date, o.due_date, o.ship_date,
  o.subtotal_cents, o.tax_cents, o.total_cents,
  c.account_number, c.title, c.first_name, c.middle_name, c.last_name, c.suffix,
  li.quantity, li.unit_price_cents, li.line_total_cents, li.product_id
FROM (
  SELECT * FROM orders WHERE territory = ?1 ORDER BY total_cents DESC, id LIMIT ?2
) o
JOIN customers c ON c.id = o.customer_id
JOIN line_items li ON li.order_id = o.id
ORDER BY o.total_cents DESC, o.id, li.id;

-- name: territory_rows
SELECT
  o.id AS order_id, o.status, o.order_date, o.due_date, o.ship_date,
  o.subtotal_cents, o.tax_cents, o.total_cents,
  c.account_number, c.title, c.first_name, c.middle_name, c.last_name, c.suffix,
  li.quantity, li.unit_price_cents, li.line_total_cents, li.product_id
FROM orders o
JOIN customers c ON c.id = o.customer_id
JOIN line_items li ON li.order_id = o.id
WHERE o.territory = ?1
ORDER BY o.id, li.id;
