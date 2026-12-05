package semisync

import (
	"testing"
	"time"
)

const ms = time.Millisecond

func TestCommitReturnsOnFirstAck(t *testing.T) {
	s := Settings{WaitForReplicaCount: 1, Timeout: 2000 * ms, WaitPoint: AfterSync}
	got := Commit(s, true, []time.Duration{9 * ms, 4 * ms})
	want := CommitResult{ReturnedAfter: 4 * ms, Acknowledged: true, VisibleAfter: 4 * ms, OperationalAfter: true}
	if got != want {
		t.Fatalf("got %+v, want %+v", got, want)
	}
}

func TestCommitWaitsForCount(t *testing.T) {
	s := Settings{WaitForReplicaCount: 2, Timeout: 2000 * ms, WaitPoint: AfterSync}
	if got := Commit(s, true, []time.Duration{4 * ms, 9 * ms}).ReturnedAfter; got != 9*ms {
		t.Fatalf("returned after %v, want 9ms", got)
	}
}

func TestCommitTimesOutAndFallsBack(t *testing.T) {
	s := Settings{WaitForReplicaCount: 2, Timeout: 2000 * ms, WaitPoint: AfterSync}
	got := Commit(s, true, []time.Duration{4 * ms, Never})
	if got.ReturnedAfter != 2000*ms || got.Acknowledged || got.OperationalAfter {
		t.Fatalf("got %+v, want a timeout that turns semisync off", got)
	}
	if got := Commit(s, false, []time.Duration{Never, Never}); got.ReturnedAfter != 0 || got.OperationalAfter {
		t.Fatalf("async commit %+v", got)
	}
	if !Commit(s, false, []time.Duration{5 * ms, Never}).OperationalAfter {
		t.Fatal("a replica that answers again should turn semisync back on")
	}
}

func TestAfterCommitIsVisibleBeforeAck(t *testing.T) {
	paused := []time.Duration{1500 * ms}
	if got := Commit(Settings{1, 2000 * ms, AfterCommit}, true, paused).VisibleAfter; got != 0 {
		t.Fatalf("AFTER_COMMIT visible after %v, want 0", got)
	}
	if got := Commit(Settings{1, 2000 * ms, AfterSync}, true, paused).VisibleAfter; got != 1500*ms {
		t.Fatalf("AFTER_SYNC visible after %v, want 1.5s", got)
	}
}

func TestParseStatus(t *testing.T) {
	before := ParseStatus(map[string]string{
		"Rpl_semi_sync_source_status":  "ON",
		"Rpl_semi_sync_source_clients": "2",
		"Rpl_semi_sync_source_yes_tx":  "694",
		"Rpl_semi_sync_source_no_tx":   "4",
	})
	if before != (Status{Operational: true, Clients: 2, YesTx: 694, NoTx: 4}) {
		t.Fatalf("got %+v", before)
	}
	after := ParseStatus(map[string]string{"Rpl_semi_sync_source_status": "OFF", "Rpl_semi_sync_source_no_tx": "8"})
	if after.Operational || UnacknowledgedSince(before, after) != 4 {
		t.Fatalf("after %+v", after)
	}
}
