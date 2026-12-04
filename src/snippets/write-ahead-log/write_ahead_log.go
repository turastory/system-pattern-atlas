// Package writeaheadlog measures how much PostgreSQL WAL an operation writes, and how much WAL a
// server has inserted but not yet flushed (what synchronous_commit = off can lose in a crash).
// It uses database/sql with any PostgreSQL driver (pgx stdlib, lib/pq); placeholders are $1.
package writeaheadlog

import (
	"context"
	"database/sql"
	"fmt"
)

// LSN is a WAL position. PostgreSQL prints it as two hex numbers, high/low 32 bits: 0/1532230.
type LSN uint64

// ParseLSN reads the text form of a pg_lsn.
func ParseLSN(s string) (LSN, error) {
	var hi, lo uint32
	if _, err := fmt.Sscanf(s, "%X/%X", &hi, &lo); err != nil {
		return 0, fmt.Errorf("parse lsn %q: %w", s, err)
	}
	return LSN(uint64(hi)<<32 | uint64(lo)), nil
}

func (l LSN) String() string { return fmt.Sprintf("%X/%X", uint32(l>>32), uint32(l)) }

func currentLSN(ctx context.Context, db *sql.DB, query string) (LSN, error) {
	var text string
	if err := db.QueryRowContext(ctx, query).Scan(&text); err != nil {
		return 0, err
	}
	return ParseLSN(text)
}

// WALBytes runs fn and returns the bytes of WAL the server generated meanwhile. On a busy
// server this includes other sessions' WAL; measure on a quiet one.
func WALBytes(ctx context.Context, db *sql.DB, fn func(context.Context) error) (int64, error) {
	start, err := currentLSN(ctx, db, "SELECT pg_current_wal_lsn()::text")
	if err != nil {
		return 0, err
	}
	if err := fn(ctx); err != nil {
		return 0, err
	}
	end, err := currentLSN(ctx, db, "SELECT pg_current_wal_lsn()::text")
	if err != nil {
		return 0, err
	}
	return int64(end - start), nil
}

// UnflushedBytes is the WAL inserted into wal_buffers but not yet flushed to disk. With
// synchronous_commit = on it is 0 right after a commit; with off, commits in this range can be
// lost if the server crashes now. A crash that leaves the operating system up loses only the
// part not yet written to it (pg_current_wal_lsn is the write position).
func UnflushedBytes(ctx context.Context, db *sql.DB) (int64, error) {
	inserted, err := currentLSN(ctx, db, "SELECT pg_current_wal_insert_lsn()::text")
	if err != nil {
		return 0, err
	}
	flushed, err := currentLSN(ctx, db, "SELECT pg_current_wal_flush_lsn()::text")
	if err != nil {
		return 0, err
	}
	return int64(inserted - flushed), nil
}
