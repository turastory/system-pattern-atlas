// Package splitbrain holds a lease lock with fencing tokens, as the lock runs on this page use it:
//   - The lock service grants the lock for a lease and hands out a token that grows with every
//     grant (with etcd, the revision of the lock key).
//   - A holder may stop between checking its lease and writing (GC pause, SIGSTOP). By then the
//     lease can have expired and another holder can have written.
//   - So the store, not the holder, decides: it keeps the highest token that has written and
//     refuses a write with a lower one.
package splitbrain

import (
	"errors"
	"sync"
	"time"
)

// Grant is one holder's turn with the lock.
type Grant struct {
	Holder    string
	Token     uint64
	ExpiresAt time.Time
}

// LeaseLock grants a lock for a lease; a new holder can take it only once the lease has expired.
type LeaseLock struct {
	mu        sync.Mutex
	lease     time.Duration
	lastToken uint64
	current   *Grant
}

// NewLeaseLock returns a lock whose first grant carries firstToken+1.
func NewLeaseLock(lease time.Duration, firstToken uint64) (*LeaseLock, error) {
	if lease <= 0 {
		return nil, errors.New("lease must be > 0")
	}
	return &LeaseLock{lease: lease, lastToken: firstToken}, nil
}

// Acquire returns the grant, or false while another holder's lease is still running.
func (l *LeaseLock) Acquire(holder string, now time.Time) (Grant, bool) {
	l.mu.Lock()
	defer l.mu.Unlock()
	if c := l.current; c != nil && c.Holder != holder && now.Before(c.ExpiresAt) {
		return Grant{}, false
	}
	l.lastToken++
	g := Grant{Holder: holder, Token: l.lastToken, ExpiresAt: now.Add(l.lease)}
	l.current = &g
	return g, true
}

// ErrStaleToken means a holder with a higher token has already written: the lock is lost.
var ErrStaleToken = errors.New("stale fencing token")

type row[T any] struct {
	value T
	fence uint64
}

// FencedStore applies a write only when its token is at least the highest one seen for the key.
type FencedStore[T any] struct {
	mu   sync.Mutex
	rows map[string]row[T]
}

// NewFencedStore returns an empty store.
func NewFencedStore[T any]() *FencedStore[T] {
	return &FencedStore[T]{rows: map[string]row[T]{}}
}

// Write stores value under key, or returns ErrStaleToken.
func (s *FencedStore[T]) Write(key string, token uint64, value T) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if r, ok := s.rows[key]; ok && token < r.fence {
		return ErrStaleToken
	}
	s.rows[key] = row[T]{value: value, fence: token}
	return nil
}

// Read returns the value and the token that wrote it.
func (s *FencedStore[T]) Read(key string) (T, uint64, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	r, ok := s.rows[key]
	return r.value, r.fence, ok
}
