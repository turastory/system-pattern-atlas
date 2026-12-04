// Package readyourwrites routes a user's reads so they see that user's own writes, over
// PostgreSQL streaming replicas. Same logic as readYourWrites.ts in this folder.
//
// After the user's write commits on the primary, keep the primary's WAL position
// (pg_current_wal_lsn()) in the user's session. Before reading for the user on a replica, check
// that the replica has replayed that far (pg_last_wal_replay_lsn()); if it hasn't within a short
// wait, read on the primary. https://www.postgresql.org/docs/17/functions-admin.html
package readyourwrites

import (
	"context"
	"database/sql"
	"time"
)

// TokenSQL runs on the primary, on the connection that just committed.
const TokenSQL = "SELECT pg_current_wal_lsn()::text"

// CaughtUpSQL runs on a replica: has it replayed WAL up to the token?
const CaughtUpSQL = "SELECT pg_last_wal_replay_lsn() >= $1::pg_lsn"

// Session is per-user state, kept wherever the user's session lives.
type Session struct {
	Token string
}

// Querier is the part of *sql.DB, *sql.Conn and *sql.Tx this package uses.
type Querier interface {
	QueryRowContext(ctx context.Context, query string, args ...any) *sql.Row
}

// RememberWrite stores the primary's WAL position in the session. Call it right after COMMIT
// returned, on the same connection (*sql.Conn or the *sql.Tx's connection), so the position is at
// or past the commit.
func RememberWrite(ctx context.Context, primary Querier, session *Session) error {
	return primary.QueryRowContext(ctx, TokenSQL).Scan(&session.Token)
}

// Node says where a read goes.
type Node int

const (
	Replica Node = iota
	Primary
)

// CaughtUp reports whether the replica has replayed up to token.
type CaughtUp func(ctx context.Context, token string) (bool, error)

// ReplicaCaughtUp checks a replica with CaughtUpSQL.
func ReplicaCaughtUp(replica Querier) CaughtUp {
	return func(ctx context.Context, token string) (bool, error) {
		var ok sql.NullBool
		err := replica.QueryRowContext(ctx, CaughtUpSQL, token).Scan(&ok)
		return ok.Valid && ok.Bool, err
	}
}

// Route decides where the user's next read goes. Without a token it reads on the replica.
// Otherwise it checks the replica every poll until timeout, then gives up and reads on the
// primary. A failed check also sends the read to the primary.
func Route(ctx context.Context, caughtUp CaughtUp, session Session, timeout, poll time.Duration) Node {
	if session.Token == "" {
		return Replica
	}
	deadline := time.Now().Add(timeout)
	for {
		ok, err := caughtUp(ctx, session.Token)
		if err != nil {
			return Primary
		}
		if ok {
			return Replica
		}
		if time.Now().Add(poll).After(deadline) {
			return Primary
		}
		select {
		case <-ctx.Done():
			return Primary
		case <-time.After(poll):
		}
	}
}
