package distributedlock

import (
	"context"
	"sync"
	"testing"
	"time"
)

// memory is one Redis instance in memory, on a clock the test moves. A paused instance never
// answers, like the docker pause in the recorded run.
type memory struct {
	mu      sync.Mutex
	now     *time.Time
	paused  bool
	value   map[string]string
	expires map[string]time.Time
}

func newMemory(now *time.Time) *memory {
	return &memory{now: now, value: map[string]string{}, expires: map[string]time.Time{}}
}

func (m *memory) live(key string) (string, bool) {
	v, ok := m.value[key]
	if ok && !m.now.Before(m.expires[key]) {
		delete(m.value, key)
		return "", false
	}
	return v, ok
}

func (m *memory) SetNXPX(ctx context.Context, key, value string, ttl time.Duration) (bool, error) {
	if m.paused {
		<-ctx.Done()
		return false, ctx.Err()
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	if _, ok := m.live(key); ok {
		return false, nil
	}
	m.value[key] = value
	m.expires[key] = m.now.Add(ttl)
	return true, nil
}

func (m *memory) Release(ctx context.Context, key, value string) (bool, error) {
	if m.paused {
		<-ctx.Done()
		return false, ctx.Err()
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	if v, ok := m.live(key); ok && v == value {
		delete(m.value, key)
		return true, nil
	}
	return false, nil
}

func cluster(now *time.Time) ([]*memory, *Redlock) {
	mems := make([]*memory, 5)
	insts := make([]Instance, 5)
	for i := range mems {
		mems[i] = newMemory(now)
		insts[i] = mems[i]
	}
	return mems, &Redlock{
		Instances: insts, TTL: 2 * time.Second, Timeout: 50 * time.Millisecond,
		Drift: 10 * time.Millisecond, Now: func() time.Time { return *now },
	}
}

func TestMajorityWithOneInstancePaused(t *testing.T) {
	now := time.Unix(0, 0)
	mems, r := cluster(&now)
	mems[4].paused = true
	a, err := r.Acquire(context.Background(), "job", "A:1")
	if err != nil || a.Votes != 4 {
		t.Fatalf("A: %v %+v", err, a)
	}
	if _, err := r.Acquire(context.Background(), "job", "B:1"); err != ErrNotAcquired {
		t.Fatalf("B while A holds: %v", err)
	}
}

func TestTwoHoldersWhenTheFirstOutlivesTheTTL(t *testing.T) {
	now := time.Unix(0, 0)
	_, r := cluster(&now)
	a, _ := r.Acquire(context.Background(), "job", "A:1")
	now = now.Add(3 * time.Second) // A was stopped past its validity
	b, err := r.Acquire(context.Background(), "job", "B:1")
	if err != nil || b.Votes != 5 {
		t.Fatalf("B after the TTL: %v", err)
	}
	if !now.After(a.ValidUntil) {
		t.Fatal("A's validity should have passed; only the caller can notice")
	}
	if n := r.Release(context.Background(), "job", "A:1"); n != 0 {
		t.Fatalf("A's release deleted %d of B's keys", n)
	}
}

func TestFailedAcquireReleasesItsMinority(t *testing.T) {
	now := time.Unix(0, 0)
	mems, r := cluster(&now)
	for _, m := range mems[:3] {
		m.value["job"], m.expires["job"] = "X:1", now.Add(time.Second)
	}
	if _, err := r.Acquire(context.Background(), "job", "A:1"); err != ErrNotAcquired {
		t.Fatalf("2 of 5 must fail: %v", err)
	}
	for i, m := range mems[3:] {
		if _, ok := m.live("job"); ok {
			t.Fatalf("instance %d still holds A's key", i+3)
		}
	}
	if q := Quorum(5); q != 3 {
		t.Fatalf("quorum %d", q)
	}
}
