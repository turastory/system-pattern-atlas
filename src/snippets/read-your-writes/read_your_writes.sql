-- Read your writes on PostgreSQL streaming replicas (PostgreSQL 17).
-- research/verify/read-your-writes/run.mjs ran these statements against postgres:17.12.

-- 1. On the primary, right after the user's COMMIT returned, on the same connection.
--    Keep the result in the user's session (a cookie, a server-side session).
SELECT pg_current_wal_lsn()::text AS token;

-- 2. On a replica, before reading for that user. $1 is the token from step 1.
--    true: the replica has replayed the write, so read here.
--    false: check again after a short pause; past the time limit, read on the primary.
--    PostgreSQL 17 and 18 have no function that waits for an LSN, so this step polls.
--    PostgreSQL 19 adds WAIT FOR LSN, which waits on a standby until the LSN is replayed.
--    https://www.postgresql.org/docs/19/sql-wait.html
SELECT pg_last_wal_replay_lsn() >= $1::pg_lsn AS caught_up;

-- 3. The user's read, on the replica that answered true (or on the primary).
SELECT bio FROM profile WHERE id = 1;
