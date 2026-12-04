-- Read skew on PostgreSQL and MySQL (InnoDB): a transfer that keeps x + y = 100, and three ways
-- to read both balances so the sum stays 100 even if the transfer commits in between.
-- research/verify/read-skew/verify-snippets.sh runs each section on PostgreSQL 17.12 and
-- MySQL 8.4.13. The snapshot sections ran with the transfer committed between their two SELECTs;
-- oneStatement ran after the transfer committed, so it checks the query, not an interleaving
-- inside one statement; in lockBoth the transfer started after the locking read.

-- ddl:
CREATE TABLE accounts (id VARCHAR(10) PRIMARY KEY, balance INT NOT NULL);
INSERT INTO accounts VALUES ('x', 50), ('y', 50);

-- transfer: moves 10 from x to y in one transaction.
BEGIN;
UPDATE accounts SET balance = balance - 10 WHERE id = 'x';
UPDATE accounts SET balance = balance + 10 WHERE id = 'y';
COMMIT;

-- snapshotPostgres: every SELECT reads the snapshot taken at the first one. A read-only
-- REPEATABLE READ transaction never gets a serialization failure on PostgreSQL.
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SELECT balance FROM accounts WHERE id = 'x';
SELECT balance FROM accounts WHERE id = 'y';
COMMIT;

-- snapshotMysql: WITH CONSISTENT SNAPSHOT takes the snapshot at START TRANSACTION instead of
-- at the first read. It needs REPEATABLE READ; at other levels the clause is ignored.
SET TRANSACTION ISOLATION LEVEL REPEATABLE READ;
START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY;
SELECT balance FROM accounts WHERE id = 'x';
SELECT balance FROM accounts WHERE id = 'y';
COMMIT;

-- oneStatement: one statement reads one snapshot, even at READ COMMITTED.
SELECT sum(balance) AS total FROM accounts WHERE id IN ('x', 'y');

-- lockBoth: shared locks on both rows; the transfer waits until this transaction ends.
-- In InnoDB a locking read sees the latest committed rows, so lock before reading, not after.
BEGIN;
SELECT id, balance FROM accounts WHERE id IN ('x', 'y') ORDER BY id FOR SHARE;
COMMIT;
