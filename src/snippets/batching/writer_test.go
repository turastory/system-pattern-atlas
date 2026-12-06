package batching

import (
	"context"
	"errors"
	"strings"
	"sync"
	"testing"
	"time"
)

type recorder struct {
	mu    sync.Mutex
	sizes []int
	fail  bool
}

func (r *recorder) exec(_ context.Context, sql string, args ...any) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.sizes = append(r.sizes, strings.Count(sql, "("))
	if r.fail {
		return errors.New(`invalid input syntax for type integer: "x"`)
	}
	return nil
}

func addAll(w *Writer, n int) []error {
	errs := make([]error, n)
	var wg sync.WaitGroup
	for i := range n {
		wg.Add(1)
		go func() {
			defer wg.Done()
			errs[i] = w.Add(context.Background(), i, i%1000, "view")
		}()
	}
	wg.Wait()
	return errs
}

func TestInsertSQL(t *testing.T) {
	got := InsertSQL("events", []string{"id", "kind"}, 2)
	want := "INSERT INTO events (id, kind) VALUES ($1, $2), ($3, $4)"
	if got != want {
		t.Fatalf("got %q, want %q", got, want)
	}
}

func TestFullBatchesGoOutAtMaxRows(t *testing.T) {
	r := &recorder{}
	w := NewWriter("events", []string{"id", "user_id", "kind"}, 100, time.Hour, r.exec)
	addAll(w, 300)
	w.Close()
	// One "(" for the column list, one per row.
	if len(r.sizes) != 3 || r.sizes[0] != 101 {
		t.Fatalf("sizes=%v, want 3 statements of 100 rows", r.sizes)
	}
}

func TestAPartialBatchGoesOutAfterMaxWait(t *testing.T) {
	r := &recorder{}
	w := NewWriter("events", []string{"id", "user_id", "kind"}, 100, 20*time.Millisecond, r.exec)
	defer w.Close()
	start := time.Now()
	addAll(w, 5)
	if waited := time.Since(start); waited < 20*time.Millisecond {
		t.Fatalf("returned after %v, before maxWait", waited)
	}
	if len(r.sizes) != 1 || r.sizes[0] != 6 {
		t.Fatalf("sizes=%v, want one statement of 5 rows", r.sizes)
	}
}

func TestOneErrorFailsTheWholeBatch(t *testing.T) {
	r := &recorder{fail: true}
	w := NewWriter("events", []string{"id", "user_id", "kind"}, 10, time.Hour, r.exec)
	defer w.Close()
	for i, err := range addAll(w, 10) {
		if err == nil {
			t.Fatalf("row %d: want the batch's error", i)
		}
	}
}

func TestWrongColumnCount(t *testing.T) {
	w := NewWriter("events", []string{"id", "kind"}, 10, time.Hour, (&recorder{}).exec)
	defer w.Close()
	if err := w.Add(context.Background(), 1); err == nil {
		t.Fatal("want an error for a short row")
	}
}
