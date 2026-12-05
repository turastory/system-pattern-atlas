// Package distributedlock takes a lock on N independent Redis instances the way the Redlock
// description in the Redis docs does: the same key and random value on every instance in
// parallel, a short timeout per instance, a majority, and a validity of TTL minus the time
// spent minus a drift margin. It talks to Redis through the Instance interface, so any client
// library fits (SET key value NX PX ttl, and release.lua for Release).
//
// The validity is a promise about the lock keys, not about the caller: a caller that pauses
// past it keeps running as if it held the lock. Protect the resource with a fencing token
// checked by the store when correctness matters.
package distributedlock

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"sync"
	"time"
)

// Instance is one independent Redis master.
type Instance interface {
	// SetNXPX runs SET key value NX PX ttl and reports whether Redis answered OK.
	SetNXPX(ctx context.Context, key, value string, ttl time.Duration) (bool, error)
	// Release runs release.lua: delete key only while it holds value. Reports a deletion.
	Release(ctx context.Context, key, value string) (bool, error)
}

// Lock is a held Redlock lock.
type Lock struct {
	Key   string
	Value string
	// Votes is how many instances answered OK.
	Votes int
	// ValidUntil is the local monotonic deadline for using the lock.
	ValidUntil time.Time
}

// ErrNotAcquired means no majority answered OK within the TTL.
var ErrNotAcquired = errors.New("distributedlock: lock not acquired")

// Redlock acquires and releases one lock name on a set of instances.
type Redlock struct {
	Instances []Instance
	TTL       time.Duration
	// Timeout per instance, small next to TTL so a dead instance costs little.
	Timeout time.Duration
	// Drift is subtracted from the validity for clock drift between processes.
	Drift time.Duration
	// Now defaults to time.Now, which carries a monotonic reading.
	Now func() time.Time
}

// Quorum is the majority of n instances.
func Quorum(n int) int { return n/2 + 1 }

// NewValue returns a value unique to owner and this request: 20 random bytes as hex.
func NewValue(owner string) (string, error) {
	b := make([]byte, 20)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return owner + ":" + hex.EncodeToString(b), nil
}

func (r *Redlock) now() time.Time {
	if r.Now != nil {
		return r.Now()
	}
	return time.Now()
}

// each runs fn on every instance in parallel, each with its own timeout, and counts true answers.
func (r *Redlock) each(ctx context.Context, fn func(context.Context, Instance) (bool, error)) int {
	var wg sync.WaitGroup
	var mu sync.Mutex
	count := 0
	for _, inst := range r.Instances {
		wg.Add(1)
		go func(inst Instance) {
			defer wg.Done()
			c, cancel := context.WithTimeout(ctx, r.Timeout)
			defer cancel()
			ok, err := fn(c, inst)
			if err == nil && ok {
				mu.Lock()
				count++
				mu.Unlock()
			}
		}(inst)
	}
	wg.Wait()
	return count
}

// Acquire tries once. On failure it releases every instance and returns ErrNotAcquired.
func (r *Redlock) Acquire(ctx context.Context, key, value string) (*Lock, error) {
	if r.Timeout <= 0 || r.Timeout >= r.TTL {
		return nil, errors.New("distributedlock: Timeout must be in (0, TTL)")
	}
	start := r.now()
	votes := r.each(ctx, func(c context.Context, inst Instance) (bool, error) {
		return inst.SetNXPX(c, key, value, r.TTL)
	})
	elapsed := r.now().Sub(start)
	validity := r.TTL - elapsed - r.Drift
	if votes >= Quorum(len(r.Instances)) && validity > 0 {
		return &Lock{Key: key, Value: value, Votes: votes, ValidUntil: start.Add(r.TTL - r.Drift)}, nil
	}
	r.Release(ctx, key, value)
	return nil, ErrNotAcquired
}

// Release deletes the lock on every instance that still holds value; returns the deletions.
func (r *Redlock) Release(ctx context.Context, key, value string) int {
	return r.each(ctx, func(c context.Context, inst Instance) (bool, error) {
		return inst.Release(c, key, value)
	})
}
