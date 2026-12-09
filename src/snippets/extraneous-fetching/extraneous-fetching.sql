-- Products and orders, with the queries of the extraneous-fetching entry. Each pair returns the
-- same answer to the application: the first query of a pair fetches more than the operation needs
-- and leaves the filtering, projection or sum to application code (products.ts), the second asks
-- the database for exactly that answer.
-- SQLite reads only the index when it holds every column a query needs (a covering index):
-- https://www.sqlite.org/optoverview.html#covering_indexes

CREATE TABLE products (
  id INTEGER PRIMARY KEY,
  category INTEGER NOT NULL,
  name TEXT NOT NULL,
  price_cents INTEGER NOT NULL,
  sell_start TEXT NOT NULL,
  description TEXT NOT NULL
);

CREATE INDEX products_category_name ON products (category, name);

CREATE TABLE orders (
  id INTEGER PRIMARY KEY,
  product_id INTEGER NOT NULL,
  total_due_cents INTEGER NOT NULL
);

-- name: all_products
SELECT * FROM products;

-- name: names_in_category
SELECT id, name FROM products WHERE category = ?;

-- name: all_in_category
SELECT * FROM products WHERE category = ?;

-- name: all_totals
SELECT total_due_cents FROM orders;

-- name: total_due
SELECT SUM(total_due_cents) AS total FROM orders;
