// Package onlineddl builds PostgreSQL indexes without blocking writes. A plain CREATE INDEX
// takes a SHARE lock, so INSERT, UPDATE and DELETE on the table wait until the build ends.
// CREATE INDEX CONCURRENTLY takes SHARE UPDATE EXCLUSIVE instead and lets writes go on, at the
// cost of two table scans, waiting for older transactions, and no transaction block. When it
// fails it leaves an INVALID index behind that still costs every write; this package drops it.
package onlineddl

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"regexp"
	"time"
)

// identifier accepts plain lower-case names, so they can be written into DDL unquoted.
var identifier = regexp.MustCompile(`^[a-z_][a-z0-9_]{0,62}$`)

// Index is a CREATE INDEX CONCURRENTLY statement for one index.
type Index struct {
	Name    string
	Table   string
	Columns string // e.g. "customer_id" or "customer_id, created_at"
	Unique  bool
}

// SQL returns the statement. It refuses names that are not plain identifiers.
func (ix Index) SQL() (string, error) {
	if !identifier.MatchString(ix.Name) || !identifier.MatchString(ix.Table) {
		return "", fmt.Errorf("index and table names must be plain identifiers: %q, %q", ix.Name, ix.Table)
	}
	unique := ""
	if ix.Unique {
		unique = "UNIQUE "
	}
	return fmt.Sprintf("CREATE %sINDEX CONCURRENTLY %s ON %s (%s)", unique, ix.Name, ix.Table, ix.Columns), nil
}

// ErrInvalidIndexDropped wraps the build error after the INVALID index it left was dropped.
var ErrInvalidIndexDropped = errors.New("dropped the invalid index the failed build left")

// CreateConcurrently runs ix on its own connection, outside any transaction (PostgreSQL rejects
// CONCURRENTLY inside one with SQLSTATE 25001). lockTimeout bounds each wait for a lock, so the
// build gives up instead of queueing behind a long transaction; 0 keeps the server's setting.
// If the build fails and leaves an INVALID index, the index is dropped with DROP INDEX
// CONCURRENTLY and the error is returned wrapped in ErrInvalidIndexDropped.
func CreateConcurrently(ctx context.Context, db *sql.DB, ix Index, lockTimeout time.Duration) error {
	statement, err := ix.SQL()
	if err != nil {
		return err
	}
	conn, err := db.Conn(ctx)
	if err != nil {
		return err
	}
	defer conn.Close()
	if lockTimeout > 0 {
		if _, err := conn.ExecContext(ctx, fmt.Sprintf("SET lock_timeout = %d", lockTimeout.Milliseconds())); err != nil {
			return err
		}
		defer conn.ExecContext(context.WithoutCancel(ctx), "RESET lock_timeout")
	}
	buildErr := func() error {
		_, err := conn.ExecContext(ctx, statement)
		return err
	}()
	if buildErr == nil {
		return nil
	}
	var valid bool
	err = conn.QueryRowContext(ctx,
		"SELECT indisvalid FROM pg_index WHERE indexrelid = to_regclass($1)", ix.Name).Scan(&valid)
	if errors.Is(err, sql.ErrNoRows) || (err == nil && valid) {
		return buildErr
	}
	if err != nil {
		return errors.Join(buildErr, err)
	}
	if _, err := conn.ExecContext(ctx, "DROP INDEX CONCURRENTLY IF EXISTS "+ix.Name); err != nil {
		return errors.Join(buildErr, fmt.Errorf("drop invalid index %s: %w", ix.Name, err))
	}
	return fmt.Errorf("%w: %w", ErrInvalidIndexDropped, buildErr)
}
