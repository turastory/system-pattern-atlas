-- MySQL 8.4: who holds up an ALTER TABLE that shows "Waiting for table metadata lock".
-- Read-only. Run from another session while the ALTER waits.

-- 1. Every metadata lock on the table: GRANTED rows are held, PENDING rows wait. A waiting
--    ALTER shows EXCLUSIVE PENDING, and queries queued behind it show SHARED_READ or
--    SHARED_WRITE PENDING. LOCK_DURATION TRANSACTION means the lock lasts until COMMIT.
SELECT t.PROCESSLIST_ID, m.LOCK_TYPE, m.LOCK_DURATION, m.LOCK_STATUS, t.PROCESSLIST_INFO
  FROM performance_schema.metadata_locks m
  JOIN performance_schema.threads t ON t.THREAD_ID = m.OWNER_THREAD_ID
 WHERE m.OBJECT_TYPE = 'TABLE' AND m.OBJECT_SCHEMA = 'atlas' AND m.OBJECT_NAME = 'orders'
 ORDER BY m.LOCK_STATUS, t.PROCESSLIST_ID;

-- 2. Open InnoDB transactions, oldest first. A holder with an empty query and a long
--    trx_started is a transaction left open after a read (an idle connection in a pool).
SELECT trx_mysql_thread_id, trx_started, trx_state, trx_query
  FROM information_schema.INNODB_TRX
 ORDER BY trx_started;

-- 3. The sys schema's pairing of waiting and blocking sessions, with a ready KILL statement.
--    It pairs each waiter with every granted lock on the table, so it also names the waiting
--    ALTER itself (its SHARED_UPGRADABLE lock) as a blocker. Kill only a holder from query 2.
SELECT waiting_pid, waiting_lock_type, waiting_query,
       blocking_pid, blocking_lock_type, sql_kill_blocking_query
  FROM sys.schema_table_lock_waits
 WHERE object_schema = 'atlas' AND object_name = 'orders';
