-- One SQLite database shared by three services. The customer team owns `customers`, the order
-- team owns `orders`, and the order and billing teams also query `customers` directly.
-- sharedSchema.test.ts loads this file into SQLite (node:sqlite), runs every named query,
-- applies each migration and runs the queries again.

CREATE TABLE customers (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  credit_limit INTEGER NOT NULL -- cents
);

CREATE TABLE orders (
  id INTEGER PRIMARY KEY,
  customer_id INTEGER NOT NULL,
  total_cents INTEGER NOT NULL
);

-- name: customer.profile
SELECT id, name, email FROM customers WHERE id = :customer;

-- name: customer.over_limit
SELECT id FROM customers WHERE credit_limit >= :cents ORDER BY id;

-- name: order.receipt
SELECT o.id, o.total_cents, c.email
FROM orders o JOIN customers c ON c.id = o.customer_id
WHERE o.id = :order;

-- name: order.credit_check
SELECT c.id FROM customers c WHERE c.id = :customer AND c.credit_limit >= :cents;

-- name: order.history
SELECT id, total_cents FROM orders WHERE customer_id = :customer ORDER BY id;

-- name: billing.dunning
SELECT c.email, SUM(o.total_cents) AS owed
FROM customers c JOIN orders o ON o.customer_id = c.id
GROUP BY c.id HAVING owed > :cents ORDER BY c.id;

-- name: billing.big_accounts
SELECT id FROM customers WHERE credit_limit >= :cents ORDER BY id;

-- migration: rename_email
-- The customer team renames a column and updates its own query in the same release.
ALTER TABLE customers RENAME COLUMN email TO email_address;

-- migration: credit_limit_as_decimal
-- The customer team keeps the limit as an exact decimal string ('1250.00') under the same
-- name. SQLite's ALTER TABLE can't change a column's type, so it rebuilds the table.
BEGIN;
CREATE TABLE customers_new (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  credit_limit TEXT NOT NULL -- decimal, for example '1250.00'
);
INSERT INTO customers_new (id, name, email, credit_limit)
SELECT id, name, email, printf('%.2f', credit_limit / 100.0) FROM customers;
DROP TABLE customers;
ALTER TABLE customers_new RENAME TO customers;
COMMIT;
