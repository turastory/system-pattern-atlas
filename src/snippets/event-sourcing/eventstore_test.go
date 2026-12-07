package eventsourcing

import (
	"errors"
	"sync"
	"testing"
	"time"
)

func deposit(amount int64) Event {
	return Event{Type: "Deposited", SchemaVersion: 2, Amount: amount}
}

func TestStaleWriterGetsAConflict(t *testing.T) {
	s := NewStore()
	if _, err := s.Append("acct", 0, deposit(100_000)); err != nil {
		t.Fatal(err)
	}
	a, _ := Load(s, "acct", nil)
	b, _ := Load(s, "acct", nil)
	if _, err := s.Append("acct", a.Version, Event{Type: "Withdrawn", SchemaVersion: 2, Amount: 70_000}); err != nil {
		t.Fatal(err)
	}
	_, err := s.Append("acct", b.Version, Event{Type: "Withdrawn", SchemaVersion: 2, Amount: 50_000})
	if !errors.Is(err, ErrWrongExpectedVersion) {
		t.Fatalf("got %v, want ErrWrongExpectedVersion", err)
	}
	if err := Withdraw(s, "acct", 50_000, 3); !errors.Is(err, ErrInsufficientFunds) {
		t.Fatalf("retry on the reloaded balance: got %v", err)
	}
	if got, _ := Load(s, "acct", nil); got.Balance != 30_000 || got.Version != 2 {
		t.Fatalf("got %+v", got)
	}
}

// Writers race on one stream: each version is taken once and no deposit is lost.
// Run with -count=10 -cpu 1,2,4.
func TestConcurrentWritersNeverShareAVersion(t *testing.T) {
	s := NewStore()
	const writers, each = 8, 50
	var wg sync.WaitGroup
	var mu sync.Mutex
	conflicts := 0
	for w := 0; w < writers; w++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for i := 0; i < each; i++ {
				for {
					a, _ := Load(s, "acct", nil)
					_, err := s.Append("acct", a.Version, deposit(10))
					if err == nil {
						break
					}
					if !errors.Is(err, ErrWrongExpectedVersion) {
						t.Error(err)
						return
					}
					mu.Lock()
					conflicts++
					mu.Unlock()
				}
			}
		}()
	}
	wg.Wait()
	a, n := Load(s, "acct", nil)
	if n != writers*each || a.Version != writers*each || a.Balance != int64(writers*each*10) {
		t.Fatalf("got %+v from %d events", a, n)
	}
	for i, e := range s.Read("acct", 0, time.Time{}) {
		if e.Version != i+1 {
			t.Fatalf("event %d has version %d", i, e.Version)
		}
	}
	t.Logf("conflicts: %d", conflicts)
}

func TestSnapshotSkipsTheEarlyEvents(t *testing.T) {
	s := NewStore()
	snaps := NewSnapshots()
	for i := 1; i <= 2_050; i++ {
		if _, err := s.Append("acct", i-1, deposit(10)); err != nil {
			t.Fatal(err)
		}
		if i%1_000 == 0 {
			a, _ := Load(s, "acct", snaps)
			snaps.Save("acct", a)
		}
	}
	full, n := Load(s, "acct", nil)
	fast, m := Load(s, "acct", snaps)
	if n != 2_050 || m != 50 || full != fast {
		t.Fatalf("full %+v (%d events), snapshot %+v (%d events)", full, n, fast, m)
	}
}

func TestUpcastAndStateAt(t *testing.T) {
	s := NewStore()
	at := func(h int) time.Time { return time.Date(2026, 12, 1, h, 0, 0, 0, time.UTC) }
	v1 := Event{Type: "Deposited", SchemaVersion: 1, LegacyAmount: 100_000, RecordedAt: at(1)}
	if _, err := s.Append("acct", 0, v1); err != nil {
		t.Fatal(err)
	}
	if _, err := s.Append("acct", 1, Event{Type: "Withdrawn", SchemaVersion: 2, Amount: 30_000, RecordedAt: at(2)}); err != nil {
		t.Fatal(err)
	}
	if got := StateAt(s, "acct", at(1).Add(30*time.Minute)); got.Balance != 100_000 {
		t.Fatalf("as of 01:30: %+v", got)
	}
	if got, _ := Load(s, "acct", nil); got.Balance != 70_000 {
		t.Fatalf("now: %+v", got)
	}
	if stored := s.Read("acct", 0, time.Time{})[0]; stored.SchemaVersion != 1 {
		t.Fatalf("stored event changed: %+v", stored)
	}
}
