package fallback

import (
	"context"
	"errors"
	"fmt"
	"testing"
	"time"
)

var (
	errUnavailable    = errors.New("shipping service unavailable")
	errNotPermitted   = errors.New("circuit breaker is OPEN")
	errInvalidAddress = errors.New("invalid address")
)

const fixed = "3 to 5 days"

func handlers() []Handler[string] {
	fixedValue := func(error) string { return fixed }
	return []Handler[string]{
		On(context.DeadlineExceeded, fixedValue),
		On(errNotPermitted, fixedValue),
		On(errUnavailable, fixedValue),
	}
}

func TestReturnsTheValueOnSuccess(t *testing.T) {
	got, err := Do(context.Background(), func(context.Context) (string, error) { return "tomorrow", nil }, handlers()...)
	if err != nil || got != "tomorrow" {
		t.Fatalf("got %q, %v; want tomorrow", got, err)
	}
}

func TestFallsBackOnNamedErrors(t *testing.T) {
	for _, cause := range []error{errUnavailable, errNotPermitted, fmt.Errorf("call: %w", errUnavailable)} {
		got, err := Do(context.Background(), func(context.Context) (string, error) { return "", cause }, handlers()...)
		if err != nil || got != fixed {
			t.Fatalf("%v: got %q, %v; want the fallback", cause, got, err)
		}
	}
}

func TestReturnsAnErrorNoHandlerNames(t *testing.T) {
	_, err := Do(context.Background(), func(context.Context) (string, error) { return "", errInvalidAddress }, handlers()...)
	if !errors.Is(err, errInvalidAddress) {
		t.Fatalf("err = %v; want invalid address to reach the caller", err)
	}
}

func TestFallsBackAfterTheTimeout(t *testing.T) {
	slow := func(ctx context.Context) (string, error) {
		select {
		case <-time.After(time.Second):
			return "late", nil
		case <-ctx.Done():
			return "", ctx.Err()
		}
	}
	start := time.Now()
	got, err := Do(context.Background(), WithTimeout(20*time.Millisecond, slow), handlers()...)
	if err != nil || got != fixed || time.Since(start) > 500*time.Millisecond {
		t.Fatalf("got %q, %v after %v; want the fallback after about 20ms", got, err, time.Since(start))
	}
}

func TestFirstMatchingHandlerWins(t *testing.T) {
	catchAll := Handler[string]{Match: func(error) bool { return true }, Recover: func(error) string { return "any" }}
	specific := On(errUnavailable, func(error) string { return "specific" })
	got, _ := Do(context.Background(), func(context.Context) (string, error) { return "", errUnavailable }, specific, catchAll)
	if got != "specific" {
		t.Fatalf("got %q; want the specific handler listed first", got)
	}
}
