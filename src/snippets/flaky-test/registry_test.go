package flakytest

import (
	"sync"
	"testing"
)

// Run with: go test -race -count=10 -shuffle=on -cpu 1,2,4 ./flaky-test/...
// Each test owns its state, so order, repeats and parallelism don't change the result.

func TestStartsEmpty(t *testing.T) {
	t.Parallel()
	if got := NewRegistry().Count(); got != 0 {
		t.Fatalf("count = %d, want 0", got)
	}
}

func TestRegisters(t *testing.T) {
	t.Parallel()
	r := NewRegistry()
	r.Register("WELCOME", 0.1)
	if got := r.Count(); got != 1 {
		t.Fatalf("count = %d, want 1", got)
	}
}

func TestRegistersConcurrently(t *testing.T) {
	t.Parallel()
	r := NewRegistry()
	var wg sync.WaitGroup
	for _, code := range []string{"A", "B", "C", "D"} {
		wg.Add(1)
		go func() {
			defer wg.Done()
			r.Register(code, 0.1)
		}()
	}
	wg.Wait()
	if got := r.Count(); got != 4 {
		t.Fatalf("count = %d, want 4", got)
	}
}

func TestExportWaitsForFinished(t *testing.T) {
	t.Parallel()
	e := StartExport(3, 0)
	<-e.Finished
	if got := e.Rows(); got != 3 {
		t.Fatalf("rows = %d, want 3", got)
	}
}
