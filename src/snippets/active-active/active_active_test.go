package activeactive

import (
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"testing"
	"time"
)

func backend(name string) *httptest.Server {
	return httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_, _ = io.WriteString(w, name)
	}))
}

func get(t *testing.T, handler http.Handler) (int, string) {
	t.Helper()
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/", nil))
	return rec.Code, rec.Body.String()
}

func balancer(t *testing.T, servers ...*httptest.Server) (*Balancer, *time.Time) {
	t.Helper()
	now := time.Unix(0, 0)
	b := &Balancer{FailTimeout: 10 * time.Second, Now: func() time.Time { return now }}
	for _, server := range servers {
		u, err := url.Parse(server.URL)
		if err != nil {
			t.Fatal(err)
		}
		b.Sides = append(b.Sides, &Side{URL: u})
	}
	return b, &now
}

func TestSplitsRequestsRoundRobin(t *testing.T) {
	b1, b2 := backend("b1"), backend("b2")
	defer b1.Close()
	defer b2.Close()
	b, _ := balancer(t, b1, b2)
	var got []string
	for i := 0; i < 4; i++ {
		_, body := get(t, b)
		got = append(got, body)
	}
	if got[0] == got[1] || got[0] != got[2] || got[1] != got[3] {
		t.Fatalf("not round robin: %v", got)
	}
}

func TestRetriesOnTheOtherSideAndSkipsTheFailedOne(t *testing.T) {
	b1, b2 := backend("b1"), backend("b2")
	defer b1.Close()
	b, now := balancer(t, b1, b2)
	b2.Close()
	for i := 0; i < 4; i++ {
		if code, body := get(t, b); code != http.StatusOK || body != "b1" {
			t.Fatalf("request %d: %d %q", i, code, body)
		}
	}
	if !b.Sides[1].downUntil.After(*now) {
		t.Fatal("b2 should be skipped for FailTimeout")
	}
}

func TestFailsWhenNoSideIsLive(t *testing.T) {
	b1 := backend("b1")
	b, _ := balancer(t, b1)
	b1.Close()
	if code, _ := get(t, b); code != http.StatusBadGateway {
		t.Fatalf("got %d", code)
	}
	if code, _ := get(t, b); code != http.StatusBadGateway {
		t.Fatalf("got %d", code)
	}
}
