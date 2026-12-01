-- Two-phase commit on PostgreSQL: what each participant database runs. The coordinator
-- (transaction manager) runs phase 1 on every participant, writes its decision durably, and only
-- then runs phase 2. Each section is named for the TypeScript and Go participant methods.

-- config: prepared transactions are off by default (max_prepared_transactions = 0). Run as a
-- superuser, then restart: the setting only takes effect at server start. Size it to at least
-- max_connections; a standby needs the same or a higher value than its primary.
ALTER SYSTEM SET max_prepared_transactions = 100;

-- ddl:
CREATE TABLE accounts (
  id text PRIMARY KEY,
  balance_cents bigint NOT NULL CHECK (balance_cents >= 0)
);

-- prepare: phase 1, in the session that did the work. The gid is a string literal shorter than
-- 200 bytes and unique among prepared transactions. After PREPARE TRANSACTION the transaction is
-- stored on disk, detached from the session, invisible until committed, and keeps its locks.
-- If PREPARE fails (a constraint, max_prepared_transactions = 0), it acts as ROLLBACK: vote no.
BEGIN;
UPDATE accounts SET balance_cents = balance_cents - 10000 WHERE id = 'alice';
PREPARE TRANSACTION 'transfer-42:accounts-1';

-- commitPrepared: phase 2, from any session, after the coordinator has logged COMMIT.
COMMIT PREPARED 'transfer-42:accounts-1';

-- rollbackPrepared: phase 2 when any participant voted no, or when a recovering coordinator
-- finds no logged decision (presumed abort).
ROLLBACK PREPARED 'transfer-42:accounts-1';

-- inDoubt: what a recovering coordinator reads on each participant. A row stays until COMMIT
-- PREPARED or ROLLBACK PREPARED, across restarts and crashes.
SELECT gid, prepared, owner, database
FROM pg_prepared_xacts
WHERE gid LIKE 'transfer-%'
ORDER BY prepared;

-- locksHeld: locks held by prepared transactions. They belong to no session (pid is NULL), so ending
-- sessions or restarting the server does not release them; COMMIT PREPARED or ROLLBACK PREPARED does.
SELECT p.gid, l.locktype, l.relation::regclass AS relation, l.mode
FROM pg_prepared_xacts p
JOIN pg_locks x ON x.locktype = 'transactionid' AND x.transactionid = p.transaction
JOIN pg_locks l ON l.virtualtransaction = x.virtualtransaction AND l.pid IS NULL
ORDER BY p.gid, l.locktype, relation, l.mode;
