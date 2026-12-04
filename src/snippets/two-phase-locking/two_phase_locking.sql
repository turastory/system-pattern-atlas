-- MySQL 8.4 InnoDB: strict two-phase locking under SERIALIZABLE, step by step in two sessions.
-- research/verify/two-phase-locking/run.mjs runs these statements on mysql:8.4.13 and records
-- what each returned (site/evidence/verify/two-phase-locking/results.tsv).

-- setup: a table with two rows.
CREATE TABLE t (id INT PRIMARY KEY, v INT NOT NULL);
INSERT INTO t VALUES (1, 50), (2, 50);

-- session1: T1 reads row 1. With autocommit off, InnoDB SERIALIZABLE runs this plain SELECT as
-- SELECT ... FOR SHARE and keeps the shared lock until COMMIT.
SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;
START TRANSACTION;
SELECT v FROM t WHERE id = 1;

-- session2: T2 (autocommit) waits here for T1's shared lock on row 1.
UPDATE t SET v = 60 WHERE id = 1;

-- locks: from a third session, while T2 waits. Expect T1's RECORD S,REC_NOT_GAP GRANTED on 1
-- and T2's RECORD X,REC_NOT_GAP WAITING on 1.
SELECT t.processlist_id AS conn, l.object_name, l.index_name, l.lock_type, l.lock_mode, l.lock_status, l.lock_data FROM performance_schema.data_locks l JOIN performance_schema.threads t ON t.thread_id = l.thread_id ORDER BY t.processlist_id, l.engine_lock_id;

-- commit: session1 releases every lock at once, and T2's UPDATE goes ahead.
COMMIT;
