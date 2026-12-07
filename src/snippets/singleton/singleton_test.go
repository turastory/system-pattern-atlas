package singleton

import (
	"sync"
	"testing"
)

// Run with -race -count=10 -cpu 1,2,4: the goroutines all ask before any of them is let go, and
// the result doesn't depend on timing because sync.OnceValue makes the others wait.
func TestDefaultIsBuiltOnce(t *testing.T) {
	start := make(chan struct{})
	got := make([]*Store, 32)
	var wg sync.WaitGroup
	for i := range got {
		wg.Add(1)
		go func() {
			defer wg.Done()
			<-start
			got[i] = Default()
		}()
	}
	close(start)
	wg.Wait()
	for _, s := range got {
		if s != got[0] {
			t.Fatal("two different instances")
		}
	}
	if n := built.Load(); n != 1 {
		t.Fatalf("constructor ran %d times", n)
	}
}

func TestInjectedStoresDontLeak(t *testing.T) {
	enabled := NewStore()
	enabled.Enable("new-checkout")
	if got := (Checkout{Flags: enabled}).Flow(); got != "new" {
		t.Fatalf("flow %q", got)
	}
	if got := (Checkout{Flags: NewStore()}).Flow(); got != "classic" {
		t.Fatalf("flow %q", got)
	}
}
