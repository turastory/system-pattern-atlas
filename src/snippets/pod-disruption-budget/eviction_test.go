package poddisruptionbudget

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"
)

func TestBudgetFollowsTheDisruptionController(t *testing.T) {
	cases := []struct {
		budget            Budget
		replicas, healthy int
		desired, allowed  int
	}{
		{Budget{MinAvailable: "2"}, 3, 3, 2, 1},
		{Budget{MaxUnavailable: "1"}, 3, 3, 2, 1},
		{Budget{MinAvailable: "2"}, 3, 2, 2, 0},
		{Budget{MinAvailable: "3"}, 3, 3, 3, 0},
		// 50% of 7 is 3.5, rounded up to 4 (Kubernetes docs, "Rounding logic").
		{Budget{MinAvailable: "50%"}, 7, 7, 4, 3},
		// maxUnavailable 30% of 1 rounds up to 1: a single replica may still be evicted.
		{Budget{MaxUnavailable: "30%"}, 1, 1, 0, 1},
		{Budget{MaxUnavailable: "0"}, 3, 3, 3, 0},
	}
	for _, c := range cases {
		desired, err := c.budget.DesiredHealthy(c.replicas)
		if err != nil || desired != c.desired {
			t.Errorf("%+v of %d: desiredHealthy %d %v, want %d", c.budget, c.replicas, desired, err, c.desired)
		}
		allowed, _ := c.budget.DisruptionsAllowed(c.replicas, c.healthy)
		if allowed != c.allowed {
			t.Errorf("%+v of %d with %d healthy: allowed %d, want %d", c.budget, c.replicas, c.healthy, allowed, c.allowed)
		}
	}
	if _, err := (Budget{MinAvailable: "1", MaxUnavailable: "1"}).DesiredHealthy(3); err == nil {
		t.Error("both fields set")
	}
}

// fakeAPI accepts an eviction only while allowed > 0, like the API server checking a budget.
type fakeAPI struct {
	mu      sync.Mutex
	allowed int
	evicted []string
}

func (f *fakeAPI) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	var ev struct {
		Kind     string `json:"kind"`
		Metadata struct {
			Name string `json:"name"`
		} `json:"metadata"`
	}
	if r.Method != http.MethodPost || !strings.HasSuffix(r.URL.Path, "/eviction") {
		http.NotFound(w, r)
		return
	}
	if err := json.NewDecoder(r.Body).Decode(&ev); err != nil || ev.Kind != "Eviction" {
		http.Error(w, "bad eviction", http.StatusBadRequest)
		return
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.allowed == 0 {
		http.Error(w, "Cannot evict pod as it would violate the pod's disruption budget.", http.StatusTooManyRequests)
		return
	}
	f.allowed--
	f.evicted = append(f.evicted, ev.Metadata.Name)
	w.WriteHeader(http.StatusCreated)
}

func TestEvictAllRetriesWhileTheBudgetRefuses(t *testing.T) {
	api := &fakeAPI{allowed: 1}
	srv := httptest.NewServer(api)
	defer srv.Close()
	// A replacement turns Ready every 30 ms and gives the budget one more disruption.
	stop := make(chan struct{})
	defer close(stop)
	go func() {
		for {
			select {
			case <-stop:
				return
			case <-time.After(30 * time.Millisecond):
				api.mu.Lock()
				api.allowed = 1
				api.mu.Unlock()
			}
		}
	}()
	c := Client{Base: srv.URL, HTTP: srv.Client()}
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	refused, err := c.EvictAll(ctx, "default", []string{"web-a", "web-b", "web-c"}, 10*time.Millisecond)
	if err != nil {
		t.Fatal(err)
	}
	if len(api.evicted) != 3 {
		t.Fatalf("evicted %v", api.evicted)
	}
	if refused["web-a"] != 0 || refused["web-b"] == 0 || refused["web-c"] == 0 {
		t.Fatalf("429s per Pod: %v", refused)
	}
}

func TestEvictAllGivesUpWhenTheBudgetNeverAllows(t *testing.T) {
	srv := httptest.NewServer(&fakeAPI{allowed: 0})
	defer srv.Close()
	c := Client{Base: srv.URL, HTTP: srv.Client()}
	ctx, cancel := context.WithTimeout(context.Background(), 100*time.Millisecond)
	defer cancel()
	refused, err := c.EvictAll(ctx, "default", []string{"web-a"}, 20*time.Millisecond)
	if !errors.Is(err, context.DeadlineExceeded) || refused["web-a"] < 2 {
		t.Fatalf("err %v, 429s %v", err, refused)
	}
}
