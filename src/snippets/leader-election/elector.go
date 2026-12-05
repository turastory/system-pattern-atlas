// Package leaderelection runs leader election on a shared lease record, the way client-go's
// leaderelection uses a Kubernetes Lease:
//   - The record names the holder and a renew time. Writes are compare-and-swap on a version,
//     so two candidates cannot both take an empty or stale slot.
//   - A candidate never compares clocks with the holder. It notes on its own clock when it last
//     saw the record change, and takes over only after LeaseDuration without a change.
//   - The leader stops leading when it has not renewed for RenewDeadline. That is shorter than
//     LeaseDuration, so a leader cut off from the store gives up before anyone can replace it.
//   - A stopped leader (GC pause, SIGSTOP) cannot check anything while stopped; the store it
//     writes to still has to reject it (fencing).
package leaderelection

import (
	"errors"
	"time"
)

// Record is the shared lease record.
type Record struct {
	Holder        string
	RenewTime     time.Time // holder's clock; only compared for change
	LeaseDuration time.Duration
	Transitions   int
}

// Store keeps the record with compare-and-swap on a version (0 means no record yet).
type Store interface {
	Get() (Record, int, bool)
	Put(r Record, version int) bool
}

// Timing holds the three durations of an elector.
type Timing struct {
	LeaseDuration, RenewDeadline, RetryPeriod time.Duration
}

// KubeDefaults are kube-controller-manager's --leader-elect-* defaults.
var KubeDefaults = Timing{LeaseDuration: 15 * time.Second, RenewDeadline: 10 * time.Second, RetryPeriod: 2 * time.Second}

// Check rejects timings where a leader could outlive its slot.
func (t Timing) Check() error {
	if t.RetryPeriod <= 0 {
		return errors.New("RetryPeriod must be > 0")
	}
	if t.RenewDeadline <= t.RetryPeriod {
		return errors.New("RenewDeadline must be greater than RetryPeriod")
	}
	if t.LeaseDuration <= t.RenewDeadline {
		return errors.New("LeaseDuration must be greater than RenewDeadline")
	}
	return nil
}

// Elector is one candidate. Times passed in come from the candidate's monotonic clock
// (time.Now() values compare on it).
type Elector struct {
	id          string
	store       Store
	timing      Timing
	observed    Record
	hasObserved bool
	observedAt  time.Time
	lastRenewAt time.Time
	leading     bool
}

// New returns an elector for candidate id.
func New(id string, store Store, timing Timing) (*Elector, error) {
	if err := timing.Check(); err != nil {
		return nil, err
	}
	return &Elector{id: id, store: store, timing: timing}, nil
}

// TryAcquireOrRenew is one try, called every RetryPeriod. It reports whether this candidate
// leads after the try.
func (e *Elector) TryAcquireOrRenew(now time.Time) bool {
	current, version, ok := e.store.Get()
	if ok && (!e.hasObserved || !same(current, e.observed)) {
		e.observed, e.hasObserved, e.observedAt = current, true, now
	}
	// An empty holder is a released slot: free at once.
	heldByOther := ok && current.Holder != "" && current.Holder != e.id
	if heldByOther && now.Before(e.observedAt.Add(current.LeaseDuration)) {
		e.leading = false
		return false
	}
	next := Record{Holder: e.id, RenewTime: now, LeaseDuration: e.timing.LeaseDuration}
	if ok {
		next.Transitions = current.Transitions
		if current.Holder != e.id {
			next.Transitions++
		}
	}
	if e.store.Put(next, version) {
		e.observed, e.hasObserved, e.observedAt = next, true, now
		e.lastRenewAt, e.leading = now, true
		return true
	}
	return e.IsLeader(now)
}

// IsLeader reports leadership; it lapses once the last renewal is RenewDeadline old.
func (e *Elector) IsLeader(now time.Time) bool {
	if e.leading && now.Sub(e.lastRenewAt) >= e.timing.RenewDeadline {
		e.leading = false
	}
	return e.leading
}

// Release gives the slot up so a candidate can take it on its next try (ReleaseOnCancel).
func (e *Elector) Release(now time.Time) {
	current, version, ok := e.store.Get()
	if !e.IsLeader(now) || !ok || current.Holder != e.id {
		return
	}
	current.Holder, current.LeaseDuration = "", time.Second
	e.store.Put(current, version)
	e.leading = false
}

func same(a, b Record) bool {
	return a.Holder == b.Holder && a.RenewTime.Equal(b.RenewTime) && a.Transitions == b.Transitions
}

// MemoryStore is an in-memory Store for tests and examples.
type MemoryStore struct {
	record  Record
	version int
}

// Get returns the record and its version.
func (m *MemoryStore) Get() (Record, int, bool) { return m.record, m.version, m.version > 0 }

// Put writes when version still matches.
func (m *MemoryStore) Put(r Record, version int) bool {
	if version != m.version {
		return false
	}
	m.record = r
	m.version++
	return true
}
