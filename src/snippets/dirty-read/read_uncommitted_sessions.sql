-- MySQL 8.4: find connections that can read uncommitted rows.
-- A session at READ UNCOMMITTED runs SELECT without locks and may return rows another
-- transaction changed but has not committed (a dirty read). Run as a user that can read
-- performance_schema; only active foreground sessions are listed.

-- 1. Sessions whose transaction_isolation is READ-UNCOMMITTED right now.
SELECT
  t.PROCESSLIST_ID   AS connection_id,
  t.PROCESSLIST_USER AS user,
  t.PROCESSLIST_HOST AS host,
  v.VARIABLE_VALUE   AS transaction_isolation
FROM performance_schema.variables_by_thread AS v
JOIN performance_schema.threads AS t ON t.THREAD_ID = v.THREAD_ID
WHERE v.VARIABLE_NAME = 'transaction_isolation'
  AND v.VARIABLE_VALUE = 'READ-UNCOMMITTED';

-- 2. The level new sessions start with (REPEATABLE-READ unless someone changed it).
SELECT @@GLOBAL.transaction_isolation AS global_transaction_isolation;
