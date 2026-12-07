// Package eventsourcing keeps an account as an append-only stream of events: appends check
// the version the writer loaded, the state is folded from the events, snapshots skip the
// early part of the stream, and v1 events are upcast on read. In memory and safe for
// concurrent use; event-store.sql is the same store in PostgreSQL.
package eventsourcing

import (
	"errors"
	"fmt"
	"sync"
	"time"
)

// Event is one stored fact. Amount is in won; SchemaVersion 1 events stored it as
// LegacyAmount, which Upcast moves into Amount on read.
type Event struct {
	Stream        string
	Version       int
	Type          string // "Opened", "Deposited" or "Withdrawn"
	SchemaVersion int
	Amount        int64
	LegacyAmount  int64
	RecordedAt    time.Time
}

// ErrWrongExpectedVersion means the stream moved on since the writer loaded it.
var ErrWrongExpectedVersion = errors.New("wrong expected version")

// ErrInsufficientFunds means the loaded balance can't cover the withdrawal.
var ErrInsufficientFunds = errors.New("insufficient funds")

// Store is an in-memory event store.
type Store struct {
	mu      sync.Mutex
	streams map[string][]Event
}

func NewStore() *Store { return &Store{streams: map[string][]Event{}} }

// Append adds events if the stream is still at expected and returns the new version.
func (s *Store) Append(stream string, expected int, events ...Event) (int, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	list := s.streams[stream]
	if len(list) != expected {
		return len(list), fmt.Errorf("%w: %s is at %d, expected %d",
			ErrWrongExpectedVersion, stream, len(list), expected)
	}
	for _, e := range events {
		e.Stream = stream
		e.Version = len(list) + 1
		if e.RecordedAt.IsZero() {
			e.RecordedAt = time.Now()
		}
		list = append(list, e)
	}
	s.streams[stream] = list
	return len(list), nil
}

// Read returns the events after afterVersion, recorded at or before asOf when it is set.
func (s *Store) Read(stream string, afterVersion int, asOf time.Time) []Event {
	s.mu.Lock()
	defer s.mu.Unlock()
	var out []Event
	for _, e := range s.streams[stream] {
		if e.Version > afterVersion && (asOf.IsZero() || !e.RecordedAt.After(asOf)) {
			out = append(out, e)
		}
	}
	return out
}

// Account is the state folded from a stream.
type Account struct {
	Balance int64
	Version int
}

// Upcast turns a v1 event into the v2 shape. The stored event is not changed.
func Upcast(e Event) Event {
	if e.SchemaVersion == 1 {
		e.Amount, e.LegacyAmount, e.SchemaVersion = e.LegacyAmount, 0, 2
	}
	return e
}

// Apply folds one event into the state.
func Apply(a Account, e Event) Account {
	e = Upcast(e)
	switch e.Type {
	case "Deposited":
		a.Balance += e.Amount
	case "Withdrawn":
		a.Balance -= e.Amount
	}
	a.Version++
	return a
}

// Snapshots keeps the latest folded state per stream.
type Snapshots struct {
	mu     sync.Mutex
	latest map[string]Account
}

func NewSnapshots() *Snapshots { return &Snapshots{latest: map[string]Account{}} }

func (s *Snapshots) Save(stream string, a Account) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.latest[stream] = a
}

func (s *Snapshots) Latest(stream string) Account {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.latest[stream]
}

// Load folds the stream from the latest snapshot (nil for none) and returns the state and
// the number of events it read.
func Load(store *Store, stream string, snaps *Snapshots) (Account, int) {
	var a Account
	if snaps != nil {
		a = snaps.Latest(stream)
	}
	events := store.Read(stream, a.Version, time.Time{})
	for _, e := range events {
		a = Apply(a, e)
	}
	return a, len(events)
}

// StateAt folds only the events recorded at or before asOf.
func StateAt(store *Store, stream string, asOf time.Time) Account {
	var a Account
	for _, e := range store.Read(stream, 0, asOf) {
		a = Apply(a, e)
	}
	return a
}

// Withdraw loads the account, checks the balance and appends with the loaded version.
// On a version conflict it reloads and decides again, up to attempts times.
func Withdraw(store *Store, stream string, amount int64, attempts int) error {
	for i := 0; ; i++ {
		a, _ := Load(store, stream, nil)
		if a.Balance < amount {
			return fmt.Errorf("%w: balance %d, withdrawal %d", ErrInsufficientFunds, a.Balance, amount)
		}
		_, err := store.Append(stream, a.Version, Event{Type: "Withdrawn", SchemaVersion: 2, Amount: amount})
		if !errors.Is(err, ErrWrongExpectedVersion) || i+1 >= attempts {
			return err
		}
	}
}
