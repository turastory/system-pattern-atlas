package horizontalscaling

import (
	"context"
	"errors"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"sync/atomic"
	"testing"
)

// roundRobin sends each request to the next backend, like nginx's default upstream method.
type roundRobin struct {
	backends []http.Handler
	next     atomic.Int64
}

func (rr *roundRobin) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	i := rr.next.Add(1) - 1
	rr.backends[int(i)%len(rr.backends)].ServeHTTP(w, r)
}

func statuses(t *testing.T, client *http.Client, base string, n int) (codes []int, instances []string) {
	t.Helper()
	for i := 0; i < n; i++ {
		resp, err := client.Get(base + "/me")
		if err != nil {
			t.Fatal(err)
		}
		resp.Body.Close()
		codes = append(codes, resp.StatusCode)
		instances = append(instances, resp.Header.Get("X-Instance"))
	}
	return codes, instances
}

func login(t *testing.T, client *http.Client, base string) {
	t.Helper()
	resp, err := client.Post(base+"/login?user=kim", "text/plain", nil)
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("login: %d", resp.StatusCode)
	}
}

func TestMemorySessionsBreakBehindRoundRobin(t *testing.T) {
	rr := &roundRobin{}
	for i := 0; i < 2; i++ {
		s := &Server{Instance: string(rune('a' + i)), Sessions: NewMemoryStore(), Rounds: 10}
		rr.backends = append(rr.backends, s.Handler())
	}
	srv := httptest.NewServer(rr)
	defer srv.Close()
	jar, _ := cookiejar.New(nil)
	client := &http.Client{Jar: jar}

	login(t, client, srv.URL) // answered by a
	codes, instances := statuses(t, client, srv.URL, 4)
	want := []int{401, 200, 401, 200} // b does not know the session; a does
	for i := range want {
		if codes[i] != want[i] {
			t.Fatalf("codes %v from %v, want %v", codes, instances, want)
		}
	}
}

func TestSharedStoreServesEveryInstance(t *testing.T) {
	shared := NewMemoryStore() // one store for all instances, standing in for a database
	rr := &roundRobin{}
	for i := 0; i < 3; i++ {
		s := &Server{Instance: string(rune('a' + i)), Sessions: shared, Rounds: 10}
		rr.backends = append(rr.backends, s.Handler())
	}
	srv := httptest.NewServer(rr)
	defer srv.Close()
	jar, _ := cookiejar.New(nil)
	client := &http.Client{Jar: jar}

	login(t, client, srv.URL)
	codes, instances := statuses(t, client, srv.URL, 6)
	seen := map[string]bool{}
	for i, code := range codes {
		if code != http.StatusOK {
			t.Fatalf("request %d to %s: %d", i, instances[i], code)
		}
		seen[instances[i]] = true
	}
	if len(seen) != 3 {
		t.Fatalf("instances %v, want all three", instances)
	}
}

func TestWorkCallsTheSharedDependency(t *testing.T) {
	var calls atomic.Int64
	s := &Server{Instance: "a", Sessions: NewMemoryStore(), Rounds: 100, Shared: func(context.Context) error {
		calls.Add(1)
		return nil
	}}
	rec := httptest.NewRecorder()
	s.Handler().ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/work", nil))
	if rec.Code != http.StatusOK || calls.Load() != 1 || rec.Header().Get("X-Instance") != "a" {
		t.Fatalf("code %d, calls %d, instance %q", rec.Code, calls.Load(), rec.Header().Get("X-Instance"))
	}

	s.Shared = func(context.Context) error { return errors.New("database busy") }
	rec = httptest.NewRecorder()
	s.Handler().ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/work", nil))
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("code %d, want 503 when the shared dependency fails", rec.Code)
	}
}

func TestBurnIsDeterministic(t *testing.T) {
	if Burn(1000) != Burn(1000) || Burn(1) == Burn(2) {
		t.Fatal("Burn must depend only on rounds")
	}
}
