// Package monotonicreads keeps one reader's reads from going back in time across PostgreSQL
// streaming replicas. Same logic as monotonicReads.ts in this folder.
//
// The reader keeps a floor: the highest WAL replay position (pg_last_wal_replay_lsn()) of any
// replica it has read from. Before reading on a replica it waits until that replica has replayed
// at least that far, or moves on to the next one.
// https://www.postgresql.org/docs/17/functions-admin.html
package monotonicreads

import (
	"context"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"time"
)

// LSN is a PostgreSQL WAL position. It prints as two hexadecimal numbers, "16/B374D848".
// https://www.postgresql.org/docs/17/datatype-pg-lsn.html
type LSN uint64

// ParseLSN reads the "16/B374D848" form.
func ParseLSN(s string) (LSN, error) {
	hi, lo, ok := strings.Cut(s, "/")
	if !ok {
		return 0, fmt.Errorf("not a WAL position: %q", s)
	}
	h, err := strconv.ParseUint(hi, 16, 32)
	if err != nil {
		return 0, fmt.Errorf("not a WAL position: %q", s)
	}
	l, err := strconv.ParseUint(lo, 16, 32)
	if err != nil {
		return 0, fmt.Errorf("not a WAL position: %q", s)
	}
	return LSN(h<<32 | l), nil
}

func (l LSN) String() string { return fmt.Sprintf("%X/%X", uint64(l)>>32, uint64(l)&0xFFFFFFFF) }

// ReplaySQL runs on a replica right after a read; its position is at least that of the read.
const ReplaySQL = "SELECT pg_last_wal_replay_lsn()::text"

// Replica is one read target. Position runs ReplaySQL; Read runs the reader's query.
type Replica[T any] struct {
	Name     string
	Position func(ctx context.Context) (LSN, error)
	Read     func(ctx context.Context) (T, error)
}

// ErrNoReplica means no replica reached the floor within the wait.
var ErrNoReplica = errors.New("no replica has reached the floor")

// Reader is one user's reader. Keep it (or its Floor) with the session, not per request.
type Reader[T any] struct {
	Replicas []Replica[T] // preferred order, sticky replica first
	Wait     time.Duration
	Poll     time.Duration
	Floor    LSN
}

// Read returns the first replica's answer that is not older than what the reader already read.
// A replica that errors is skipped.
func (r *Reader[T]) Read(ctx context.Context) (T, string, error) {
	var zero T
	for _, replica := range r.Replicas {
		if !r.reaches(ctx, replica) {
			continue
		}
		value, err := replica.Read(ctx)
		if err != nil {
			continue
		}
		position, err := replica.Position(ctx)
		if err != nil {
			continue
		}
		if position > r.Floor {
			r.Floor = position
		}
		return value, replica.Name, nil
	}
	return zero, "", fmt.Errorf("%w: %s", ErrNoReplica, r.Floor)
}

func (r *Reader[T]) reaches(ctx context.Context, replica Replica[T]) bool {
	for waited := time.Duration(0); ; waited += r.Poll {
		position, err := replica.Position(ctx)
		if err != nil {
			return false
		}
		if position >= r.Floor {
			return true
		}
		if waited+r.Poll > r.Wait {
			return false
		}
		select {
		case <-ctx.Done():
			return false
		case <-time.After(r.Poll):
		}
	}
}
