package dnsresolution

import (
	"context"
	"errors"
	"slices"
	"testing"
	"time"
)

func TestCacheKeepsAnswersForTTLAndFailuresForNegativeTTL(t *testing.T) {
	now := time.Unix(0, 0)
	calls := 0
	answer := []string{"10.88.0.11"}
	var fail error
	c := &Cache{
		Lookup: func(context.Context, string) ([]string, error) {
			calls++
			return answer, fail
		},
		TTL:         5 * time.Second,
		NegativeTTL: time.Second,
		Now:         func() time.Time { return now },
	}
	ctx := context.Background()
	c.LookupHost(ctx, "api.app.test")
	answer = []string{"10.88.0.12"}
	now = now.Add(4 * time.Second)
	if got, _ := c.LookupHost(ctx, "api.app.test"); got[0] != "10.88.0.11" || calls != 1 {
		t.Fatalf("within TTL: got %v after %d calls", got, calls)
	}
	now = now.Add(time.Second)
	if got, _ := c.LookupHost(ctx, "api.app.test"); got[0] != "10.88.0.12" || calls != 2 {
		t.Fatalf("after TTL: got %v after %d calls", got, calls)
	}

	fail = errors.New("no such host")
	c.LookupHost(ctx, "new.app.test")
	c.LookupHost(ctx, "new.app.test")
	if calls != 3 {
		t.Fatalf("a failure must be cached: %d calls", calls)
	}
	now = now.Add(time.Second)
	c.LookupHost(ctx, "new.app.test")
	if calls != 4 {
		t.Fatalf("a failure must expire after NegativeTTL: %d calls", calls)
	}
}

func TestCacheWithZeroTTLAsksEveryTime(t *testing.T) {
	calls := 0
	c := &Cache{Lookup: func(context.Context, string) ([]string, error) { calls++; return nil, nil }}
	for range 3 {
		c.LookupHost(context.Background(), "api.app.test")
	}
	if calls != 3 {
		t.Fatalf("got %d calls, want 3", calls)
	}
}

func TestCandidatesFollowNdots(t *testing.T) {
	search := []string{"default.svc.cluster.local", "svc.cluster.local", "cluster.local"}
	got := Candidates("api.app.test", search, 5)
	want := []string{
		"api.app.test.default.svc.cluster.local.",
		"api.app.test.svc.cluster.local.",
		"api.app.test.cluster.local.",
		"api.app.test.",
	}
	if !slices.Equal(got, want) {
		t.Fatalf("ndots 5: got %v", got)
	}
	if got := Candidates("api.app.test.", search, 5); !slices.Equal(got, []string{"api.app.test."}) {
		t.Fatalf("trailing dot: got %v", got)
	}
	if got := Candidates("api.app.test", search, 2); got[0] != "api.app.test." {
		t.Fatalf("ndots 2: got %v", got)
	}
}
