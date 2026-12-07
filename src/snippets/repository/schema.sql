-- Tables behind SqlCustomerRepository and SqlOrderRepository (customerRepository.ts).
-- Only the repositories' SQL names these columns, so renaming one changes the repository file
-- and a migration, not the domain code.
CREATE TABLE customers (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  tier TEXT NOT NULL DEFAULT 'basic'
);

CREATE TABLE orders (
  id INTEGER PRIMARY KEY,
  customer_id INTEGER NOT NULL REFERENCES customers (id),
  created_at INTEGER NOT NULL,
  total_cents INTEGER NOT NULL
);

-- recentWithCustomer reads the newest orders first with one JOIN; this index serves its
-- ORDER BY created_at DESC LIMIT ? without sorting the whole table.
CREATE INDEX orders_created_at ON orders (created_at);
