package hedge

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"testing"
	"time"
)

var errUnavailable = errors.New("UNAVAILABLE")

// fakeBackend answers attempt n after delays[n-1], or fails with errs[n-1].
type fakeBackend struct {
	delays []time.Duration
	errs   []error

	mu        sync.Mutex
	sent      []int
	cancelled []int
}

func (b *fakeBackend) send(ctx context.Context, attempt int) (string, error) {
	b.mu.Lock()
	b.sent = append(b.sent, attempt)
	b.mu.Unlock()
	select {
	case <-time.After(b.delays[attempt-1]):
		if attempt <= len(b.errs) && b.errs[attempt-1] != nil {
			return "", b.errs[attempt-1]
		}
		return fmt.Sprintf("reply %d", attempt), nil
	case <-ctx.Done():
		b.mu.Lock()
		b.cancelled = append(b.cancelled, attempt)
		b.mu.Unlock()
		return "", ctx.Err()
	}
}

func (b *fakeBackend) sentCount() int {
	b.mu.Lock()
	defer b.mu.Unlock()
	return len(b.sent)
}

func TestNoCopyWhenTheFirstAnswersInTime(t *testing.T) {
	b := &fakeBackend{delays: []time.Duration{5 * time.Millisecond, 0}}
	got, err := Do(context.Background(), Policy{MaxAttempts: 2, HedgingDelay: 200 * time.Millisecond}, nil, b.send)
	if err != nil || got != "reply 1" || b.sentCount() != 1 {
		t.Fatalf("got %q, %v after %d sends; want reply 1 after 1", got, err, b.sentCount())
	}
}

func TestCopyAfterHedgingDelayWinsAndCancelsTheSlowOne(t *testing.T) {
	b := &fakeBackend{delays: []time.Duration{2 * time.Second, 5 * time.Millisecond}}
	start := time.Now()
	got, err := Do(context.Background(), Policy{MaxAttempts: 2, HedgingDelay: 30 * time.Millisecond}, nil, b.send)
	if err != nil || got != "reply 2" {
		t.Fatalf("got %q, %v; want reply 2", got, err)
	}
	if elapsed := time.Since(start); elapsed > time.Second {
		t.Fatalf("took %v; the hedge should answer well before the slow copy", elapsed)
	}
	deadline := time.Now().Add(time.Second)
	for {
		b.mu.Lock()
		n := len(b.cancelled)
		b.mu.Unlock()
		if n == 1 {
			break
		}
		if time.Now().After(deadline) {
			t.Fatal("the slow copy was not cancelled")
		}
		time.Sleep(time.Millisecond)
	}
}

func TestZeroDelaySendsEveryCopyAtOnce(t *testing.T) {
	b := &fakeBackend{delays: []time.Duration{50 * time.Millisecond, 50 * time.Millisecond, time.Millisecond}}
	got, err := Do(context.Background(), Policy{MaxAttempts: 3}, nil, b.send)
	if err != nil || got != "reply 3" || b.sentCount() != 3 {
		t.Fatalf("got %q, %v after %d sends; want reply 3 after 3", got, err, b.sentCount())
	}
}

func TestNonFatalErrorSendsTheNextCopyAtOnce(t *testing.T) {
	b := &fakeBackend{
		delays: []time.Duration{time.Millisecond, time.Millisecond},
		errs:   []error{errUnavailable, nil},
	}
	policy := Policy{
		MaxAttempts:  2,
		HedgingDelay: time.Second,
		IsNonFatal:   func(err error) bool { return errors.Is(err, errUnavailable) },
	}
	start := time.Now()
	got, err := Do(context.Background(), policy, nil, b.send)
	if err != nil || got != "reply 2" || time.Since(start) > 500*time.Millisecond {
		t.Fatalf("got %q, %v after %v; want reply 2 without waiting for the delay", got, err, time.Since(start))
	}
}

func TestFatalErrorIsReturnedAtOnce(t *testing.T) {
	invalid := errors.New("INVALID_ARGUMENT")
	b := &fakeBackend{delays: []time.Duration{time.Millisecond}, errs: []error{invalid}}
	_, err := Do(context.Background(), Policy{MaxAttempts: 2, HedgingDelay: time.Second}, nil, b.send)
	if !errors.Is(err, invalid) || b.sentCount() != 1 {
		t.Fatalf("err = %v after %d sends; want INVALID_ARGUMENT after 1", err, b.sentCount())
	}
}

func TestBudgetAllowsOneCopyPerTenRequests(t *testing.T) {
	budget := &Budget{MaxExtraLoad: 0.1, MaxBalance: 2}
	allowed := 0
	for range 30 {
		budget.OnRequest()
		if budget.TryHedge() {
			allowed++
		}
	}
	if allowed != 3 {
		t.Fatalf("allowed = %d; want 3", allowed)
	}
}

func TestEmptyBudgetStopsTheHedge(t *testing.T) {
	b := &fakeBackend{delays: []time.Duration{60 * time.Millisecond, time.Millisecond}}
	budget := &Budget{MaxExtraLoad: 0.1, MaxBalance: 2}
	got, err := Do(context.Background(), Policy{MaxAttempts: 2, HedgingDelay: 10 * time.Millisecond}, budget, b.send)
	if err != nil || got != "reply 1" || b.sentCount() != 1 {
		t.Fatalf("got %q, %v after %d sends; want reply 1 after 1", got, err, b.sentCount())
	}
}
