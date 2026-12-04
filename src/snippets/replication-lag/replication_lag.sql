-- Measuring replication lag (PostgreSQL 17, MySQL 8.4).
-- research/verify/replication-lag ran these statements against postgres:17.12 and mysql:8.4.13.

-- 1. PostgreSQL, on the primary: one row per standby.
--    write_lag, flush_lag, replay_lag: how late the standby wrote, flushed and replayed recent WAL.
--    They turn NULL a short time after the standby caught up on an idle primary.
--    replay_bytes: WAL the standby has not replayed yet. 0 means caught up, whatever the lags say.
SELECT application_name, EXTRACT(epoch FROM write_lag) * 1000 AS write_lag_ms, EXTRACT(epoch FROM flush_lag) * 1000 AS flush_lag_ms, EXTRACT(epoch FROM replay_lag) * 1000 AS replay_lag_ms, pg_wal_lsn_diff(pg_current_wal_lsn(), replay_lsn) AS replay_bytes FROM pg_stat_replication ORDER BY application_name;

-- 2. PostgreSQL, on a standby: time since the last replayed commit's commit time.
--    It keeps growing while the primary commits nothing, even though nothing is behind.
SELECT EXTRACT(epoch FROM now() - pg_last_xact_replay_timestamp()) * 1000 AS since_replay_ms;

-- 3. MySQL, on the replica: read Seconds_Behind_Source.
--    Whole seconds between the replica's clock and the source timestamp of the event being
--    applied. 0 when nothing is being applied, NULL when the applier thread is not running.
SHOW REPLICA STATUS;
