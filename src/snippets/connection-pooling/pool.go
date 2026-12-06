// Package connectionpooling sizes Go's database/sql pool and caps the wait for a connection.
//
// A *sql.DB is already a pool of zero or more connections, safe for concurrent use. Its limits
// are off or small by default: SetMaxOpenConns defaults to 0 (no limit) and SetMaxIdleConns to
// 2, so a burst can open a connection for every goroutine, and only two stay idle in the pool
// afterwards. Set both to the pool size the database can take, and keep the sum over all
// instances under the server's max_connections.
//
// When every connection is in use, DB.Conn blocks until one is returned or its context ends.
// WithConn gives that wait its own deadline, so a pool that has run dry fails a request after
// AcquireTimeout instead of holding it.
package connectionpooling

import (
	"context"
	"database/sql"
	"errors"
	"math"
	"time"
)

// Config is the pool of one instance.
type Config struct {
	MaxOpenConns    int           // SetMaxOpenConns; the most connections in use and idle
	MaxIdleConns    int           // SetMaxIdleConns; keep it equal to MaxOpenConns to reuse them
	ConnMaxLifetime time.Duration // SetConnMaxLifetime; 0 keeps a connection whatever its age
	ConnMaxIdleTime time.Duration // SetConnMaxIdleTime; 0 keeps an idle connection
	AcquireTimeout  time.Duration // how long WithConn waits for a connection
}

// Configure applies cfg to db's pool.
func Configure(db *sql.DB, cfg Config) {
	db.SetMaxOpenConns(cfg.MaxOpenConns)
	db.SetMaxIdleConns(cfg.MaxIdleConns)
	db.SetConnMaxLifetime(cfg.ConnMaxLifetime)
	db.SetConnMaxIdleTime(cfg.ConnMaxIdleTime)
}

// ErrAcquireTimeout is returned when no connection became free within AcquireTimeout.
var ErrAcquireTimeout = errors.New("connectionpooling: timed out waiting for a connection")

// WithConn takes a connection from db, waiting at most cfg.AcquireTimeout, runs work on it
// with ctx, and gives it back to the pool.
func WithConn(ctx context.Context, db *sql.DB, cfg Config, work func(context.Context, *sql.Conn) error) error {
	acquireCtx, cancel := context.WithTimeout(ctx, cfg.AcquireTimeout)
	defer cancel()
	conn, err := db.Conn(acquireCtx)
	if err != nil {
		if errors.Is(err, context.DeadlineExceeded) && ctx.Err() == nil {
			return ErrAcquireTimeout
		}
		return err
	}
	defer conn.Close() // returns the connection to the pool
	return work(ctx, conn)
}

// Size estimates the connections a steady load keeps in use with Little's law: requests per
// second times how long each holds a connection, rounded up. It is a starting point, not a
// limit the database can take.
func Size(requestsPerSecond float64, hold time.Duration) int {
	return int(math.Ceil(requestsPerSecond * hold.Seconds()))
}
