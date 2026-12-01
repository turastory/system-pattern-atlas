package twophasecommit

import (
	"context"
	"errors"
	"reflect"
	"sync"
	"testing"
)

type fakeParticipant struct {
	name           string
	voteNo         bool
	failCommitOnce bool
	mu             sync.Mutex
	txs            map[string]string
}

func newFake(name string) *fakeParticipant {
	return &fakeParticipant{name: name, txs: map[string]string{}}
}

func (f *fakeParticipant) Name() string { return f.name }

func (f *fakeParticipant) Prepare(_ context.Context, gid string) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.voteNo {
		f.txs[gid] = "aborted"
		return errors.New("check constraint violated")
	}
	f.txs[gid] = "prepared"
	return nil
}

func (f *fakeParticipant) finish(gid, state string) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.txs[gid] != "prepared" {
		return errors.New("prepared transaction does not exist")
	}
	f.txs[gid] = state
	return nil
}

func (f *fakeParticipant) CommitPrepared(_ context.Context, gid string) error {
	if f.failCommitOnce {
		f.failCommitOnce = false
		return errors.New("connection reset")
	}
	return f.finish(gid, "committed")
}

func (f *fakeParticipant) RollbackPrepared(_ context.Context, gid string) error {
	return f.finish(gid, "aborted")
}

func (f *fakeParticipant) InDoubt(context.Context) ([]string, error) {
	var gids []string
	for gid, state := range f.txs {
		if state == "prepared" {
			gids = append(gids, gid)
		}
	}
	return gids, nil
}

type memoryLog struct {
	decisions map[string]Decision
	crash     bool
}

func (m *memoryLog) Write(_ context.Context, txID string, d Decision) error {
	if m.crash {
		return errors.New("coordinator crashed")
	}
	m.decisions[txID] = d
	return nil
}

func (m *memoryLog) Read(_ context.Context, txID string) (Decision, error) {
	return m.decisions[txID], nil
}

func states(ps []*fakeParticipant, txID string) []string {
	out := []string{}
	for _, p := range ps {
		out = append(out, p.txs[GID(txID, p.name)])
	}
	return out
}

func participants(ps []*fakeParticipant) []Participant {
	out := make([]Participant, len(ps))
	for i, p := range ps {
		out[i] = p
	}
	return out
}

func TestCommitsWhenAllVoteYes(t *testing.T) {
	ps := []*fakeParticipant{newFake("accounts-1"), newFake("accounts-2")}
	log := &memoryLog{decisions: map[string]Decision{}}
	d, unresolved, err := CommitDistributed(context.Background(), "transfer-42", participants(ps), log)
	if err != nil || d != Commit || len(unresolved) != 0 {
		t.Fatalf("got %s %v %v", d, unresolved, err)
	}
	if got := states(ps, "transfer-42"); !reflect.DeepEqual(got, []string{"committed", "committed"}) {
		t.Fatalf("states %v", got)
	}
}

func TestOneNoAbortsAll(t *testing.T) {
	ps := []*fakeParticipant{newFake("accounts-1"), newFake("accounts-2")}
	ps[1].voteNo = true
	log := &memoryLog{decisions: map[string]Decision{}}
	d, _, _ := CommitDistributed(context.Background(), "transfer-43", participants(ps), log)
	if d != Abort || !reflect.DeepEqual(states(ps, "transfer-43"), []string{"aborted", "aborted"}) {
		t.Fatalf("decision %s states %v", d, states(ps, "transfer-43"))
	}
}

func TestCrashBeforeDecisionIsPresumedAbort(t *testing.T) {
	ps := []*fakeParticipant{newFake("accounts-1"), newFake("accounts-2")}
	log := &memoryLog{decisions: map[string]Decision{}, crash: true}
	if _, _, err := CommitDistributed(context.Background(), "transfer-44", participants(ps), log); err == nil {
		t.Fatal("want the crash error")
	}
	if got := states(ps, "transfer-44"); !reflect.DeepEqual(got, []string{"prepared", "prepared"}) {
		t.Fatalf("want both in doubt, got %v", got)
	}
	log.crash = false
	resolved, err := Recover(context.Background(), participants(ps), log)
	if err != nil || len(resolved) != 2 || resolved[0].Decision != Abort {
		t.Fatalf("resolved %v %v", resolved, err)
	}
	if got := states(ps, "transfer-44"); !reflect.DeepEqual(got, []string{"aborted", "aborted"}) {
		t.Fatalf("states %v", got)
	}
}

func TestRecoveryFinishesALoggedCommit(t *testing.T) {
	ps := []*fakeParticipant{newFake("accounts-1"), newFake("accounts-2")}
	ps[1].failCommitOnce = true
	log := &memoryLog{decisions: map[string]Decision{}}
	_, unresolved, _ := CommitDistributed(context.Background(), "transfer-45", participants(ps), log)
	if !reflect.DeepEqual(unresolved, []string{"accounts-2"}) {
		t.Fatalf("unresolved %v", unresolved)
	}
	resolved, _ := Recover(context.Background(), participants(ps), log)
	want := []Resolution{{Participant: "accounts-2", GID: "transfer-45:accounts-2", Decision: Commit}}
	if !reflect.DeepEqual(resolved, want) {
		t.Fatalf("resolved %v", resolved)
	}
}

func TestQuoteGID(t *testing.T) {
	if q, _ := QuoteGID("it's"); q != "'it''s'" {
		t.Fatalf("got %s", q)
	}
	if _, err := QuoteGID(string(make([]byte, 200))); err == nil {
		t.Fatal("want an error at 200 bytes")
	}
	if TxID(GID("transfer-42", "accounts-1")) != "transfer-42" {
		t.Fatal("TxID")
	}
}
