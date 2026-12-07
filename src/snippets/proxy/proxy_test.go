package proxy

import (
	"bytes"
	"errors"
	"fmt"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
)

// store is the real subject: report i is from day i%365, and Purge deletes through the store's
// own Delete.
type store struct {
	mu      sync.Mutex
	days    map[int]int
	gets    int
	deletes int
}

func newStore(n int) *store {
	s := &store{days: map[int]int{}}
	for i := 0; i < n; i++ {
		s.days[i] = i % 365
	}
	return s
}

func (s *store) Get(_ User, id int) ([]byte, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.gets++
	return []byte(fmt.Sprintf("report %d", id)), nil
}

func (s *store) Delete(_ User, id int) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, ok := s.days[id]; !ok {
		return fmt.Errorf("report %d: not found", id)
	}
	delete(s.days, id)
	s.deletes++
	return nil
}

func (s *store) Purge(u User, beforeDay int) (int, error) {
	s.mu.Lock()
	var old []int
	for id, day := range s.days {
		if day < beforeDay {
			old = append(old, id)
		}
	}
	s.mu.Unlock()
	for _, id := range old {
		if err := s.Delete(u, id); err != nil {
			return 0, err
		}
	}
	return len(old), nil
}

var (
	bob   = User{Name: "bob", Role: "viewer"}
	carol = User{Name: "carol", Role: "ops"}
	alice = User{Name: "alice", Role: "admin"}
)

// Run with -count=10 -cpu 1,2,4: concurrent first calls must still build one store.
func TestLazyBuildsTheStoreOnceOnFirstUse(t *testing.T) {
	var built atomic.Int32
	lazy := NewLazy(func() Reports { built.Add(1); return newStore(2000) })
	if built.Load() != 0 {
		t.Fatal("built before the first call")
	}
	var wg sync.WaitGroup
	for i := 0; i < 64; i++ {
		wg.Add(1)
		go func(id int) {
			defer wg.Done()
			if _, err := lazy.Get(bob, id); err != nil {
				t.Error(err)
			}
		}(i)
	}
	wg.Wait()
	if built.Load() != 1 {
		t.Fatalf("built %d stores, want 1", built.Load())
	}
}

func TestCachingAnswersRepeatsAndEvictsTheLeastRecentlyUsed(t *testing.T) {
	s := newStore(10)
	c := NewCaching(s, 2)
	for _, id := range []int{1, 2, 1, 3, 2, 1} {
		if _, err := c.Get(bob, id); err != nil {
			t.Fatal(err)
		}
	}
	// 1 miss, 2 miss, 1 hit, 3 miss (evicts 2), 2 miss (evicts 1), 1 miss
	if hits, misses := c.Stats(); hits != 1 || misses != 5 || s.gets != 5 {
		t.Fatalf("hits %d misses %d store gets %d, want 1 5 5", hits, misses, s.gets)
	}
}

func TestCachingDropsDeletedReports(t *testing.T) {
	s := newStore(10)
	c := NewCaching(s, 4)
	_, _ = c.Get(alice, 1)
	if err := c.Delete(alice, 1); err != nil {
		t.Fatal(err)
	}
	_, _ = c.Get(alice, 1)
	if s.gets != 2 {
		t.Fatalf("store gets %d, want 2: the deleted report was served from the cache", s.gets)
	}
}

func TestCachingIsSafeForConcurrentReaders(t *testing.T) {
	c := NewCaching(newStore(100), 8)
	var wg sync.WaitGroup
	for g := 0; g < 8; g++ {
		wg.Add(1)
		go func(g int) {
			defer wg.Done()
			for i := 0; i < 200; i++ {
				if _, err := c.Get(bob, (g*7+i)%20); err != nil {
					t.Error(err)
				}
			}
		}(g)
	}
	wg.Wait()
	if hits, misses := c.Stats(); hits+misses != 1600 {
		t.Fatalf("hits+misses %d, want 1600", hits+misses)
	}
}

func TestGuardChecksRolesAndAuditsWhatItLetsThrough(t *testing.T) {
	var audit bytes.Buffer
	g := NewGuard(newStore(2000), &audit)
	for _, u := range []User{bob, carol} {
		if err := g.Delete(u, 5); !errors.Is(err, ErrForbidden) {
			t.Errorf("%s: %v, want forbidden", u.Name, err)
		}
	}
	if err := g.Delete(alice, 10); err != nil {
		t.Fatal(err)
	}
	if audit.String() != "delete id=10 by=alice\n" {
		t.Fatalf("audit %q", audit.String())
	}
}

func TestGuardNeverSeesTheDeletesTheStoreMakesOnItself(t *testing.T) {
	var audit bytes.Buffer
	s := newStore(2000)
	n, err := NewGuard(s, &audit).Purge(carol, 30)
	if err != nil || n != 180 || s.deletes != 180 {
		t.Fatalf("purged %d (%v), store deletes %d; want 180", n, err, s.deletes)
	}
	if got := strings.Count(audit.String(), "delete id="); got != 0 {
		t.Fatalf("audit has %d delete lines, want 0", got)
	}
}
