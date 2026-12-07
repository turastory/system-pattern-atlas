package servicediscovery

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strconv"
	"sync"
	"testing"
	"time"
)

func TestNextIndexFollowsConsulRules(t *testing.T) {
	cases := []struct{ sent, returned, want uint64 }{{1, 42, 42}, {42, 40, 1}, {1, 0, 1}}
	for _, c := range cases {
		if got := NextIndex(c.sent, c.returned); got != c.want {
			t.Fatalf("NextIndex(%d, %d) = %d, want %d", c.sent, c.returned, got, c.want)
		}
	}
}

// fakeConsul answers a blocking query at once when the client's index is behind, and holds
// it until the list changes otherwise.
type fakeConsul struct {
	mu      sync.Mutex
	index   int
	list    []string
	changed chan struct{}
}

func (f *fakeConsul) set(list ...string) {
	f.mu.Lock()
	f.index++
	f.list = list
	close(f.changed)
	f.changed = make(chan struct{})
	f.mu.Unlock()
}

func (f *fakeConsul) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.URL.Query().Get("passing") != "true" {
		http.Error(w, "want passing=true", http.StatusBadRequest)
		return
	}
	asked, _ := strconv.Atoi(r.URL.Query().Get("index"))
	f.mu.Lock()
	changed := f.changed
	behind := asked < f.index
	f.mu.Unlock()
	if !behind {
		select {
		case <-changed:
		case <-r.Context().Done():
			return
		}
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	entries := []map[string]any{}
	for _, addr := range f.list {
		entries = append(entries, map[string]any{"Service": map[string]any{"Address": addr, "Port": 8080}})
	}
	w.Header().Set("X-Consul-Index", strconv.Itoa(f.index))
	_ = json.NewEncoder(w).Encode(entries)
}

func TestWatcherSeesDeregistrationAtOnce(t *testing.T) {
	consul := &fakeConsul{index: 9, changed: make(chan struct{})}
	consul.set("10.89.0.11", "10.89.0.12")
	server := httptest.NewServer(consul)
	defer server.Close()

	w := &Watcher{Consul: server.URL, Service: "web", Wait: 5 * time.Second}
	lists := make(chan []Instance, 4)
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	go w.Run(ctx, func(list []Instance) { lists <- list })

	if first := <-lists; len(first) != 2 {
		t.Fatalf("first list: %v", first)
	}
	a, _ := w.Pick()
	b, _ := w.Pick()
	if a.Address == b.Address {
		t.Fatalf("round robin picked %s twice", a.Address)
	}
	start := time.Now()
	consul.set("10.89.0.11")
	select {
	case second := <-lists:
		if len(second) != 1 || second[0].Address != "10.89.0.11" {
			t.Fatalf("second list: %v", second)
		}
		if waited := time.Since(start); waited > time.Second {
			t.Fatalf("the change took %v to arrive", waited)
		}
	case <-time.After(3 * time.Second):
		t.Fatal("the blocking query did not return on the change")
	}
}
