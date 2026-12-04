-- Monotonic reads on PostgreSQL streaming replicas (PostgreSQL 17).
-- research/verify/monotonic-reads/run.mjs ran these statements against postgres:17.12 through
-- monotonicReads.ts.

-- 1. The reader's read, on the replica it picked.
SELECT v FROM reg WHERE id = 1;

-- 2. Right after the read, on the same replica: the position is at least that of the data the
--    read saw. Keep the highest one in the reader's session as its floor.
SELECT pg_last_wal_replay_lsn()::text AS lsn;

-- 3. Before reading on any replica: compare step 2's result there with the floor
--    (pg_lsn compares with >=). Below the floor: wait and ask again, or try the next replica.
--    PostgreSQL 19 adds WAIT FOR LSN, which can replace the polling on a standby.
--    https://www.postgresql.org/docs/19/sql-wait.html
SELECT pg_last_wal_replay_lsn() >= $1::pg_lsn AS reached_floor;
