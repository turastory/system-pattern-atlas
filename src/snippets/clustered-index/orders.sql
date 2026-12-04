-- MySQL 8.4, InnoDB. The PRIMARY KEY is the clustered index: its leaf pages hold whole rows,
-- sorted by id. Every secondary index entry holds its own columns plus the primary key.

CREATE TABLE orders (
  -- Short and increasing: new rows go to the end of the clustered index, and every secondary
  -- index entry carries these 8 bytes. A random UUID key would scatter inserts over the leaves
  -- and make each secondary entry longer.
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  customer_id INT             NOT NULL,
  created_at  DATETIME        NOT NULL,
  amount      INT             NOT NULL,
  note        VARCHAR(200)    NOT NULL,
  PRIMARY KEY (id),
  -- Entries are (customer_id, id).
  KEY orders_customer (customer_id)
) ENGINE = InnoDB;

-- Answered from orders_customer alone (EXPLAIN Extra: Using index):
SELECT id FROM orders WHERE customer_id = 42;

-- Finds ids in orders_customer, then each row in the clustered index by id:
SELECT amount FROM orders WHERE customer_id = 42;
