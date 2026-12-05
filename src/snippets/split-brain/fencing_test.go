package splitbrain

import (
	"errors"
	"testing"
	"time"
)

func TestLeaseLockGrantsAfterLease(t *testing.T) {
	start := time.Unix(0, 0)
	lock, err := NewLeaseLock(2*time.Second, 32)
	if err != nil {
		t.Fatal(err)
	}
	a, ok := lock.Acquire("A", start)
	if !ok || a.Token != 33 {
		t.Fatalf("A = %+v, %v", a, ok)
	}
	if _, ok := lock.Acquire("B", start.Add(1999*time.Millisecond)); ok {
		t.Fatal("B got the lock during A's lease")
	}
	b, ok := lock.Acquire("B", start.Add(2*time.Second))
	if !ok || b.Token <= a.Token {
		t.Fatalf("B = %+v, %v", b, ok)
	}
	if _, err := NewLeaseLock(0, 0); err == nil {
		t.Fatal("zero lease accepted")
	}
}

func TestFencedStoreRefusesOldToken(t *testing.T) {
	start := time.Unix(0, 0)
	lock, _ := NewLeaseLock(2*time.Second, 0)
	store := NewFencedStore[string]()
	a, _ := lock.Acquire("A", start)
	// A checks its lease here, then stops for 5 s.
	b, _ := lock.Acquire("B", start.Add(2430*time.Millisecond))
	if err := store.Write("doc", b.Token, "B"); err != nil {
		t.Fatal(err)
	}
	if err := store.Write("doc", a.Token, "A"); !errors.Is(err, ErrStaleToken) {
		t.Fatalf("stale write: %v", err)
	}
	if value, fence, _ := store.Read("doc"); value != "B" || fence != b.Token {
		t.Fatalf("row = %q, %d", value, fence)
	}
	if err := store.Write("doc", b.Token, "B again"); err != nil {
		t.Fatalf("same token: %v", err)
	}
}
