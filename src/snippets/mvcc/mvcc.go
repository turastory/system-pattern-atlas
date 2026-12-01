// Package mvcc has the visibility rules PostgreSQL and MySQL InnoDB apply to row versions, and
// a database/sql check that finds the transactions keeping old versions alive.
//
// PostgreSQL keeps every version in the table with t_xmin and t_xmax; VACUUM removes dead ones
// that no snapshot can see. InnoDB updates rows in place and rebuilds old versions from the
// undo log; purge discards undo records no read view needs.
package mvcc

import (
	"context"
	"database/sql"
	"slices"
)

// Snapshot is pg_current_snapshot(): xmin:xmax:xip_list.
type Snapshot struct {
	Xmin, Xmax uint64
	Xip        []uint64
}

// Tuple is a heap tuple header. Xmax is 0 while no transaction has deleted or updated it.
type Tuple struct{ Xmin, Xmax uint64 }

// committedBefore reports whether xid committed before the snapshot was taken.
func committedBefore(xid uint64, s Snapshot, committed func(uint64) bool) bool {
	if xid >= s.Xmax || slices.Contains(s.Xip, xid) {
		return false
	}
	return committed(xid)
}

// TupleVisible: the inserter committed before the snapshot and the deleter, if any, did not.
func TupleVisible(t Tuple, s Snapshot, committed func(uint64) bool) bool {
	if !committedBefore(t.Xmin, s, committed) {
		return false
	}
	return t.Xmax == 0 || !committedBefore(t.Xmax, s, committed)
}

// Removable reports whether VACUUM may remove t: its deleter committed before horizon, the
// oldest backend_xmin of any running transaction.
func Removable(t Tuple, horizon uint64, committed func(uint64) bool) bool {
	return t.Xmax != 0 && t.Xmax < horizon && committed(t.Xmax)
}

// ReadView mirrors InnoDB's ReadView (storage/innobase/include/read0types.h).
type ReadView struct {
	UpLimitID  uint64   // m_up_limit_id: ids below are visible
	LowLimitID uint64   // m_low_limit_id: ids at or above are not
	IDs        []uint64 // m_ids: read-write transactions active at creation
	CreatorID  uint64   // m_creator_trx_id: 0 for a read-only transaction
}

// ChangesVisible is ReadView::changes_visible.
func (v ReadView) ChangesVisible(trxID uint64) bool {
	if trxID < v.UpLimitID || (v.CreatorID != 0 && trxID == v.CreatorID) {
		return true
	}
	if trxID >= v.LowLimitID {
		return false
	}
	return !slices.Contains(v.IDs, trxID)
}

// Version is one version of a row: the clustered index record or an undo log record.
type Version struct {
	TrxID uint64 // DB_TRX_ID of the writer
	Value int64
}

// ConsistentRead walks chain (newest first, following DB_ROLL_PTR) to the first version v can
// see. It returns that value, whether one was found, and how many versions it read.
func ConsistentRead(chain []Version, v ReadView) (value int64, found bool, versionsRead int) {
	for i, version := range chain {
		if v.ChangesVisible(version.TrxID) {
			return version.Value, true, i + 1
		}
	}
	return 0, false, len(chain)
}

// Dialect selects the queries for CheckMVCC.
type Dialect string

const (
	PostgreSQL Dialect = "postgresql"
	MySQL      Dialect = "mysql"
)

var oldTransactionsSQL = map[Dialect]string{
	PostgreSQL: `SELECT pid, state, EXTRACT(EPOCH FROM now() - xact_start)::int
FROM pg_stat_activity
WHERE backend_xmin IS NOT NULL AND pid <> pg_backend_pid() AND xact_start IS NOT NULL
ORDER BY xact_start`,
	MySQL: `SELECT trx_mysql_thread_id, trx_state, TIMESTAMPDIFF(SECOND, trx_started, NOW())
FROM information_schema.INNODB_TRX
ORDER BY trx_started`,
}

var backlogSQL = map[Dialect]string{
	PostgreSQL: "SELECT COALESCE(SUM(n_dead_tup), 0)::bigint FROM pg_stat_user_tables",
	MySQL:      "SELECT count FROM information_schema.INNODB_METRICS WHERE name = 'trx_rseg_history_len'",
}

// OldTransaction is a transaction holding old versions: a PostgreSQL pid or a MySQL
// connection id, to end with pg_terminate_backend or KILL.
type OldTransaction struct {
	ID         int64
	State      string
	AgeSeconds int64
}

// Report is the cleanup backlog (dead tuples or history list length) and the transactions open
// for at least the requested age, oldest first.
type Report struct {
	Backlog         int64
	OldTransactions []OldTransaction
}

// CheckMVCC reads the backlog and the transactions open for at least minAgeSeconds.
func CheckMVCC(ctx context.Context, db *sql.DB, d Dialect, minAgeSeconds int64) (Report, error) {
	var r Report
	if err := db.QueryRowContext(ctx, backlogSQL[d]).Scan(&r.Backlog); err != nil {
		return r, err
	}
	rows, err := db.QueryContext(ctx, oldTransactionsSQL[d])
	if err != nil {
		return r, err
	}
	defer rows.Close()
	for rows.Next() {
		var t OldTransaction
		if err := rows.Scan(&t.ID, &t.State, &t.AgeSeconds); err != nil {
			return r, err
		}
		if t.AgeSeconds >= minAgeSeconds {
			r.OldTransactions = append(r.OldTransactions, t)
		}
	}
	return r, rows.Err()
}
