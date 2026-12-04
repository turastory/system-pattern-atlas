-- CockroachDB: HLC timestamps seen from SQL, with two sessions s1 and s2.
-- Run the blocks in order, each in the session its header names.
-- An HLC timestamp prints as wall time in nanoseconds, a dot, then a 10-digit logical counter.

-- [setup]
CREATE TABLE accounts (id STRING PRIMARY KEY, owner STRING);
CREATE TABLE audit (id INT PRIMARY KEY);
INSERT INTO accounts VALUES ('a', 'early');

-- [s2] s2 starts first: its timestamp is set here.
BEGIN;
SELECT count(*) FROM audit;

-- [s1] s1 starts later and reads row a.
BEGIN;
SELECT owner FROM accounts WHERE id = 'a';
SELECT cluster_logical_timestamp(), now();
COMMIT;

-- [s2] s2's timestamp is below s1's read of row a, so this write is pushed just above that read.
UPSERT INTO accounts VALUES ('a', 'late');
COMMIT;

-- [s1] The commit timestamp of row a's latest version.
SELECT owner, crdb_internal_mvcc_timestamp FROM accounts WHERE id = 'a';

-- [s1] Read row a as of s1's timestamp, then as of the write's timestamp.
-- :t1 and :t2 are placeholders, not SQL: replace them with quoted values before running.
-- :t1 is what cluster_logical_timestamp() returned; :t2 is the crdb_internal_mvcc_timestamp above,
-- for example '1796355992795567450.0000000001'.
SELECT owner FROM accounts AS OF SYSTEM TIME :t1 WHERE id = 'a';
SELECT owner FROM accounts AS OF SYSTEM TIME :t2 WHERE id = 'a';
