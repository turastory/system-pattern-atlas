// Package semisync models MySQL semisynchronous replication on the source and reads its status.
// Same logic as semiSync.ts in this folder.
//
// The source waits until rpl_semi_sync_source_wait_for_replica_count replicas have acknowledged
// receipt of a transaction (written to their relay log and flushed). If that doesn't happen within
// rpl_semi_sync_source_timeout, the commit returns anyway and the source falls back to
// asynchronous replication until a semisynchronous replica catches up.
// https://dev.mysql.com/doc/refman/8.4/en/replication-semisync.html
// https://dev.mysql.com/doc/refman/8.4/en/replication-options-source.html
// https://dev.mysql.com/doc/refman/8.4/en/replication-semisync-monitoring.html
package semisync

import (
	"context"
	"database/sql"
	"sort"
	"strconv"
	"time"
)

// WaitPoint is rpl_semi_sync_source_wait_point.
type WaitPoint string

const (
	AfterSync   WaitPoint = "AFTER_SYNC"
	AfterCommit WaitPoint = "AFTER_COMMIT"
)

// Settings are the source's semisync variables.
type Settings struct {
	WaitForReplicaCount int           // rpl_semi_sync_source_wait_for_replica_count
	Timeout             time.Duration // rpl_semi_sync_source_timeout
	WaitPoint           WaitPoint     // rpl_semi_sync_source_wait_point
}

// Defaults are the MySQL 8.4 defaults.
var Defaults = Settings{WaitForReplicaCount: 1, Timeout: 10 * time.Second, WaitPoint: AfterSync}

// CommitResult says when one commit returns and what it leaves behind.
type CommitResult struct {
	ReturnedAfter    time.Duration // after the source synced its binary log
	Acknowledged     bool          // enough replicas acknowledged before it returned
	VisibleAfter     time.Duration // when other sessions on the source can see it
	OperationalAfter bool          // Rpl_semi_sync_source_status after this commit
}

// Never marks a replica that doesn't acknowledge (stopped, paused, cut off).
const Never time.Duration = -1

// Commit applies the wait rule to one commit. operational is Rpl_semi_sync_source_status before
// it; ackDelays has one entry per semisynchronous replica. While the source is asynchronous the
// commit doesn't wait, and a replica that acknowledges again counts as caught up. This is a
// simplification: the manual says only that semisync resumes when a semisynchronous replica
// catches up, without saying how it decides; this model takes one reply as enough.
func Commit(s Settings, operational bool, ackDelays []time.Duration) CommitResult {
	var acks []time.Duration
	for _, d := range ackDelays {
		if d != Never {
			acks = append(acks, d)
		}
	}
	sort.Slice(acks, func(i, j int) bool { return acks[i] < acks[j] })
	if !operational {
		return CommitResult{OperationalAfter: len(acks) > 0}
	}
	acknowledged := len(acks) >= s.WaitForReplicaCount && acks[s.WaitForReplicaCount-1] <= s.Timeout
	returned := s.Timeout
	if acknowledged {
		returned = acks[s.WaitForReplicaCount-1]
	}
	visible := returned
	if s.WaitPoint == AfterCommit {
		// AFTER_COMMIT commits to the storage engine before it waits.
		visible = 0
	}
	return CommitResult{ReturnedAfter: returned, Acknowledged: acknowledged, VisibleAfter: visible, OperationalAfter: acknowledged}
}

// Status holds the semisync status variables on the source.
type Status struct {
	Operational bool  // Rpl_semi_sync_source_status
	Clients     int64 // Rpl_semi_sync_source_clients
	YesTx       int64 // Rpl_semi_sync_source_yes_tx
	NoTx        int64 // Rpl_semi_sync_source_no_tx
}

// StatusSQL runs on the source.
const StatusSQL = "SHOW GLOBAL STATUS LIKE 'Rpl_semi_sync_source_%'"

// ParseStatus reads Variable_name/Value pairs from StatusSQL.
func ParseStatus(values map[string]string) Status {
	count := func(name string) int64 {
		n, _ := strconv.ParseInt(values[name], 10, 64)
		return n
	}
	return Status{
		Operational: values["Rpl_semi_sync_source_status"] == "ON",
		Clients:     count("Rpl_semi_sync_source_clients"),
		YesTx:       count("Rpl_semi_sync_source_yes_tx"),
		NoTx:        count("Rpl_semi_sync_source_no_tx"),
	}
}

// ReadStatus runs StatusSQL on the source.
func ReadStatus(ctx context.Context, source *sql.DB) (Status, error) {
	rows, err := source.QueryContext(ctx, StatusSQL)
	if err != nil {
		return Status{}, err
	}
	defer rows.Close()
	values := map[string]string{}
	for rows.Next() {
		var name, value string
		if err := rows.Scan(&name, &value); err != nil {
			return Status{}, err
		}
		values[name] = value
	}
	return ParseStatus(values), rows.Err()
}

// UnacknowledgedSince counts commits that returned without an acknowledgement between two
// reads. Each can be lost if the source dies before a replica receives it; alert on any.
func UnacknowledgedSince(before, after Status) int64 {
	if after.NoTx < before.NoTx {
		return 0
	}
	return after.NoTx - before.NoTx
}
